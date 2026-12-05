
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const vm = require('node:vm');

const cases = [
  ["241","06/06/2022 Corvallis Urban Renewal Agency","06_06_2022_Corvallis_Urban_Renewal_Agency"],
  ["241","06/02/14 Neighborhood and Community Development - Part 2","06_02_14_neighborhood_and_community_development_part_2"],
  ["241","10/10/16 Neighborhood & Community Development and Economic Development & Finance 5p Monday","10_10_16_neighborhood_community_development_economic_development_finance"],
  ["241","Teaching and Education Events Video · Bear In Mind: The Battle for the Future of UC Berkeley","ucberkeley_webcast_itunesu_390700245"],
  ["241","Panel 1: Culture, Identity, and the Social Contract","ucberkeley_webcast_itunesu_390700245"],
  ["241","Zoning Board of Appeals 2-6-17","zoning-board-of-appeals-2-6-17"],
  ["241","Board of Public Works, 10-4-21","board-of-public-works-10-4-21"],
  ["241","(02/05/18) Public Works Committee Meeting","public-works-committee-02-05-18"],
  ["241","Teaching and Education Events Video · Golden Apple Award Ceremony 2009","ucberkeley_webcast_itunesu_390700245","1. 2009-04-29 - Golden Apple Award Ceremony 2009.mp4"],
  ["511","Hellraiser: Judgment (2018) - Full Movie [HD]","hellraiser-judgment-2018"],
  ["241","01/06/14 Neighborhood and Community Development Standing Committee","01_06_14_Neighborhood_and_Community_Development_Standing_Committee"],
  ["241","Reno City Planning Commission - February 15, 2023","cornv-Reno_City_Planning_Commission_February_15_2023"],
  ["241","RHDC Certificate of Appropriateness Committee - October 26, 2023","crnc-RHDC_Certificate_of_Appropriateness_Committee_-_October_26_2023"],
  ["241","Committee on Public Works Meeting_09032019.mp4","committee-on-public-works-meeting-09032019"],
  ["241","Public Affairs Events : CSPAN2 : December 3, 2026","CSPAN2_20261203_071000_Public_Affairs_Events"],
  ["241","Miami Beach Youth Athletics - Basketball Drills","Miami_Beach_Youth_Athletics_-_Basketball_Drills"],
  ["227","SNES Longplay [223] Top Gear 3000","SNES_Longplay_223_Top_Gear_3000"],
  ["234","God Is The Ultimate Cause of Natural Disaster - Part 1","god-is-the-ultimate-cause-of-natural-disaster"],
  ["241","01/06/2020 Corvallis City Council","01_06_2020_Corvallis_City_Council"],
  ["241","01/13/14 Standing Committees (Public Works & Safety / Administration & Human Services)","01_13_14_Standing_Committees_Public_Works_Safety_Administration_Human_Services"],
  ["241","Spring Valley Community Planning Group meeting","sv-planning-group-meeting"],
  ["241","Inauguration of Bongbong Marcos: The GMA News coverage | TV RECORDING","00052_202602"],
  ["242","NOVA: The Williamsburg File","NOVATheWilliamsburgFile"],
  ["242","City of Casselberry City Commission Meeting","openpublica-casselberry-florida-civicclerk-casselberryfl-514"],
  ["242","Yoga Nidra for Winter - Yoga with Melissa 604","604-hd"],
  ["243","[PARTIAL] Friday Night Dinner | S1 E1 | The Sofabed","friday-night-dinner-sofabed-partial"],
  ["243","Friday Night Dinner | S4 E4 | The Pyjamas | (1/2)","friday-night-dinner-pyjamas"],
  ["507","Donald Duck Og Vennene Hans 2025 NRK 1","13-donald-duck-og-vennene-hans-2025-nrk-1"],
  ["507","Balamory Series 3 Train Ride","balamory-series-3-train-ride"],
  ["507","Signed BBC News","BBCNEWS_20260828_120000_Signed"],
  ["508","Alive From Off Center — Bill Irwin As Seen on TV","AliveFromOffCenter1984S03e01BillIrwinAsSeenOnTv"],
  ["508","(OUTDATED) Clips of Billy Mays commercial lost media","more-possible-lost-billy-mays-infomercials-update"],
  ["509","(2006) Weatherscan Music - Track 3 (Backwards)","2006-weatherscan-track-3-backwards"],
  ["509","2008 promo for Beach & Surf Reports","2008-promo-for-beach-surf-reports"],
  ["509","1994 TWC Music Mix Halloween","1994-twc-music-mix-halloween"],
  ["227","HD Nation 12: Popcorn Hour C-200 Review, Top 5 Horror Films in HD, Top Gear goes HD, New Blu-ray Releases!","hd-nation-12"],
  ["241","City of Geneva, Illinois Live Stream","cg_0862-City_of_Geneva_Illinois_Live_Stream-eWpEfeAQNYs"],
  ["241","Historic Preservation Commission Meeting Nov. 17, 2026","cg_0862-Historic_Preservation_Commission_Meeting_Nov._17_2026-wEJc_6QSfmA"],
  ["241","Raleigh Stormwater Management Advisory Commission – November 5, 2026","crnc-Raleigh_Stormwater_Management_Advisory_Commission_November_5_2026-Z4LAc5vKghk"],
  ["242","WE WHO ARE LOST 11.17.2026 Exodus 20","11172026"],
  ["242","Conservation Commission 12/19/18","a58ma-Conservation_Commission_12_19_18"],
  ["242","10 Hours Of Relaxing Jungle Sounds - Planet Earth II - Earth Unplugged","10-hours-of-relaxing-jungle-sounds-planet-earth-ii-earth-unplugged"],
  ["251","20 Hours Of George Wood","10-hours-of-george-wood-mu-n-8t-9jjxn-i"],
  ["251","BronxTalk | Jan. 3, 10, 17, 24, 31, 2011","01001DBronxTalkJanuary311"],
  ["251","18th Annual Wellesley's Wonderful Weekend Concert & Fireworks","18th_Annual_Wellesley_s_Wonderful_Weekend_Concert_Fireworks"],
  ["501","James Bond 007: Nightfire PC Trailer","007-nf-pc-web-hi"],
  ["501","Alien Rogue Incursion Evolved Edition PS5 Xbox PC Launch Trailer","002-003-alien-rogue-incursion-evolved-edition-ps-5-xbox-pc-launch-trailer"],
  ["508","Cocos Island Sharks of Treasure Island 1990 Time Life Video Tape","Cocos_Island_Sharks_of_Treasure_Island_1990_Time_Life_Video_Tape"],
  ["508","No Dragons for Tea — Safety Story Time","cotitfl-No_Dragons_for_Tea_Safety_Story_Time"],
  ["509","30 Days Of Emulations Day 5/30 - Chicago IL","chicagoil00"],
  ["509","WeatherStar XL — Amarillo, Texas","amarillotx00","30 Days of Emulations Day 4-30 Amarillo TX.ia.mp4"],
  ["229","PBS Kids 24 hour recording (May 5 to 7, 2024)","pbs-kids-24-hour-recording"],
  ["229","The Frugal Gourmet (various episodes)","frugal-gourmet"],
  ["234","Island Focus – Episode 52, Waikalua Loko Iʻa (Part 2)","Island_Focus_Episode_52_Waikalua_Loko_I_a_Part_2"],
  ["231","Charlie Rose 2008-08-15","Charlie-Rose-2008-08-15"],
  ["216","What The Tech 284 — Black Friday Trends","WhatTheTech284"],
  ["223","Kurdish Qur’an translation","quraninkurdishmp3cuzvideonewtranslation"],
  ["223","Breaking the Magician's Code: Magic's Biggest Secrets Finally Revealed","MagicsBiggestSecretsFinallyRevealed"],
  ["223","Breaking In — Season 1 Episode 1","Breaking.In.S01E01.720p.HDTV.x2641"],
  ["223","Breaking Bad — Season 1","20200522_20200522_1309breaking-bad-season-01"],
  ["227","Dragon Ball GT: Step into the Grand Tour Edition","dragon-ball-gt-step-into-the-grand-tour-edition"],
  ["227","The Grand Tour: Scenic Railway Journeys of the World","the-grand-tour-scenic-railway-journeys-of-the-world"],
  ["227","Top Gear style Race Harrow Weald to Belmont Circle","az-recorder-20230915-160239_FU0dQUBj"],
  ["229","Between the Lions Season 1","10-lionels-antlers"],
  ["229","Epicuros — Terra Nova (Space Ambient)","024.-epicuros-terra-nova-video"],
  ["229","TechTV Screen Savers and Mark Twain VHS recording","2002.00.00-techtv-screen-savers-whyy-mark-twain-techtv-screen-savers-tech-live"],
  ["231","Assembly Line Yeah! — June 22, 2020","assembly-line-yeah-monday-june-22nd-2020"],
  ["234","Regular Sarasota City Commission Meeting","openpublica-sarasota-florida-3cebb170-740f-4450-856f-7b149b4d919f"],
  ["234","City Commission Strategic Plan Finalization Workshop","commission-strategy-workshop"],
  ["202","Bud Spencer & Terence Hill — Fight Scenes (150 Min Comp)","000-mixed-scenes-150-min-comp"],
  ["202","Yuukai Boukou (1981) Kensuke Sawa","00001-1_20260113"],
  ["202","Imported film with broad comedy tags","00001_20260228"],
  ["227","Construction of Three Small Homes","31-10"],
  ["227","08/21/1980","aapb-cpb-aacip-259-9s1kkb6s"],
  ["202","Imported off-genre movie","00008_202603"],
  ["202","Chikan densha: Ikenai tsuma-tachi","00.00.00.000-01.02.19.961"],
  ["202","Imported off-genre movie","00001-1-1"],
  ["202","Imported off-genre movie","00001-2-1_202602"],
  ["202","Imported off-genre movie","00001-2_202602"],
  ["134","Big Trouble In Little China Fully Engorged Edition + Joe Bob Briggs","big-trouble-in-little-china-fully-engorged-edition","Big Trouble in Little China Fully Engorged Edition.mp4"],
  ["202","New World Next Week: Episode 141 — Flu Shot Narcolepsy","20130124NewWorldNextWeek141"],
  ["202","1st Annual TV Guide Awards (1999)","1stannualtvguideawards1999"],
  ["223","Fabulous Funny Fridays 24","01Opening_20180320"],
  ["223","Jesus the anarchist? Jesus calls Philip, meets Nathanael","027._20200429"],
  ["224","Today : WRC : January 13, 2012 7:00am-11:00am EST","WRC_20120113_120000_Today"],
  ["226","Mondo Topless (in English)","0000-90467"],
  ["227","2009 JUN 21 James May on the Moon","2009JUN21_James_May_on_the_Moon"],
  ["227","James May's Toy Stories · Airfix","james-mays-toy-stories-s01-complete_202604"],
  ["227","Unrelated video reused as an automotive result","311-pedoorthocatholicmuslim"],
  ["227","Charlie Rose 2008-08-15","Charlie-Rose-2008-08-15"],
  ["129","Descendants The Royal Wedding 2021","descendants.-the.-royal.-wedding.-2021.-hulu.-web.-h-264-rbb"],
  ["154","1986 ( Nov ) Waltons, Miami Vice","1986-nov-waltons-miami-vice"],
  ["202","1st Annual SUASA Candlelight Vigil — September 28, 2014","1st_Annual_SUASA_Candlelight_Vigil_-_September_28_2014"],
  ["202","Music clips | c. 1980–1981","1981-music-programs"],
  ["208","10 Years Of Thomas","10-years-of-thomas_202609"],
  ["129","Breaking: King Charles Makes a Major Move — Royal Family Stunned","breaking-king-charles-makes-a-major-move-royal-family-stunned"],
  ["129","Breaking: Princess Anne Speaks Out","breaking-princess-anne-speaks-out-after-tense-moment-with-king-charles-queen-cam"],
  ["154","A Generation of Sociopaths by Bruce Cannon Gibney","a-generation-of-sociopaths-how-the-baby-boomers-betrayed-america-by-author-bruce-cannon-gibney"],
  ["154","Kelly’s Quest: Gerri Cannon Interview","actonma-Kelly_s_Quest_Transnational_Journey_-_NH_Gerri_Cannon"],
  ["154","Eric Boulander and Cannon and the Boxes, live at the Iron Factory","2021-06-18-21-09-41"],
  ["202","Indigen — Episode 274","indigen-episode-274"],
  ["205","001 Al Fatiha","001AlFaatiha_201510"],
  ["208","10 Years of Thomas and Friends — Segments","10-years-of-thomas-and-friends-but-only-the-segments"],
  ["208","True Adventure — Mountain Climber & Explorer Jack Graham","0E8pQXNUNiLGy9UJJBr5bHub0FHcBZ"],
  ["208","Footage of Olympic Stadium in Berlin; Bomb Damage to Potsdamer Railroad Station","18-sfp-9233"],
  ["211","I’ve Got Munchies — Takes a Bite Out of Tuna Tomato Rice Cakes","igm-173-internet-device"],
  ["213","Suni’s Shoutout for NASA TV","nasa_tv-Suni_s_Shoutout_for_NASA-TV"],
  ["129","Launching of Ocean Liner Queen Elizabeth","78894CunardWhiteStar"],
  ["129","A Walk in the Garden with Liz Davey","A_Walk_in_the_Garden_with_Liz_Davey_-_Episode_39"],
  ["133","A Taste of Theater — Tom Parks","scm-443482-2514atasteoftheatertomparks"],
  ["134","Drive-In Theater Jakarta","drive-in-theater-jakarta"],
  ["134","Drive-In Theater — Do or Die Party","drive-in-theater-do-or-die-party-incorporated"],
  ["136","Madame Web Double Feature Movie Night","7-12-24-aksually-sing-madame-web-double-feature-movie-night-w-prezoh"],
  ["152","Arcade Fire — Unstaged","1-arcade-fire-unstaged-full-show-hd"],
  ["154","2017 Cannon Falls High School Commencement","2017_Cannon_Falls_High_School_Commencement"],
  ["154","16-55471 Fernandez","16-55471_fernandez_california"],
  ["158","Puppets of Praise Christmas Concert","GailHartman_PuppetsofPraise_ChristmasConcert"],
  ['100', 'Epicuros - Alien Landscapes (Ambient, PsyChill, Chillout)', '004.-epicuros-alien-landscapes-video'],
  ['100', "01 Let's Read Platformdecay Murderbot 13 8 By Martha Wells May 2026", '01-lets-read-platformdecay-murderbot-13-8'],
  ['102', 'Malizia. SP', 'Malizia.SP'],
  ['104', 'Ferndale High Marching Band — Holiday Parade', 'wrokmi-Ferndale_HS_Marching_Band_at_the_2012_Holiday_Magic_Parade.'],
  ['105', 'Final Girl Friday: The Horror Filmography of Director Jordan Peele!', '16-final-girl-friday-the-horror-filmography-of-director-jordan-peele-special-gue'],
  ['105', 'A BUCKET OF BLOOD (1959) FULL MOVIE 4k | Roger Corman’s Classic Black Comedy Horror', 'a-bucket-of-blood_202607'],
  ['105', '3000 Miles to Graceland', '3000-miles-to-graceland'],
  ['105', 'Andy Warhol’s Bad (1977)', 'andy-warhols-bad-1977-from-laserdisc-1'],
  ['105', 'A New Leaf (1971)', 'a-new-leaf-1971-br_202402'],
  ['105', "A Grunt's Life (2019)", 'a_grunts_life'],
  ['105', 'Black Panther Discussion', 'Blackpantherforthefinalgoddamntimesohelpmegodalsoconnoriswrong'],
  ['107', 'The Four Horsemen of the Apocalypse (1921) · Reel 1', 'The_Four_Horsemen_of_the_Apocalypse', 'fh1_512kb.mp4'],
  ['109', 'JUNGLE QUEEN (1945) Part 3 with commentary', '011-jungle-queen-pt-3', '011 Jungle Queen Pt 3.ia.mp4'],
  ['111', 'Murder a la Mod (1968)', 'murder-_a_la_mod_1968', 'videoplayback (12).mp4'],
  ['101', 'Down with the Sickness: A Psychological Horror Excursion', 'twitch-vod-v2910735426'],
  ['105', 'American Beauty (1999) eng dub + esp sub', 'american-beauty.mp-4'],
  ['105', 'Boogiie Byrd Spike Lee Official Hip Hop Music Video', 'BoogiieByrdSpikeLeeOfficialHipHopMusicVideo'],
  ['105', 'CNN Tonight', 'CNNW_20150605_020000_CNN_Tonight'],
  ['105', 'Squawk on the Street', 'CNBC_20130813_130000_Squawk_on_the_Street'],
  ['106', '12th Silk Road International Film Festival China Open Feed 1080i', '12th-silk-road-international-film-festival-china-open-feed-2025-09-26'],
  ['112', 'A Colombian Requiem 2', '02-eng-requiem-feb-17'],
  ['112', '12 Angry Men (1957)', '12-angry-men_202605'],
  ['114', '1995 NCCMAA Show in Its Entirety', '1995-nccmaa-show-in-its-entirety-copy-2'],
  ['115', 'Ultraman: Operation Ultra No. 1', 'ultraman1'],
  ['115', 'Ultra Q — Goro and Goroh', 'UQ2BN'],
  ['115', 'Gammera The Invincible — 4K Restoration Reconstruction', '1966-gammera-the-invincible-4-k-sdr-reconstruction'],
  ['117', '2016 Golden Film Award GFA Winners Long Version', '2016GoldenFilmAwardGFAWinnersLongVersion'],
  ['119', 'The Discarnates', 'the-discarnates-1988_202409'],
  ['119', 'Rubbers Lover (1996)', 'rubbers-lover-1996'],
  ['119', 'Samurai X', 'samurai-x_202607'],
  ['120', 'Markus Lanz', 'DW_20200904_173000_Markus_Lanz'],
  ['120', 'Dateline', 'MSNOW_20261102_060000_Dateline'],
  ['120', 'The Late Show With Stephen Colbert', 'KPIX_20200129_073500_The_Late_Show_With_Stephen_Colbert'],
  ['122', 'The Saturday Night Showdown', 'GBN_20240525_190000_The_Saturday_Night_Showdown'],
  ['122', 'Wait in the Wings: Every Musical This Year, But I’m Drunk & Didn’t See Any', 'every-musical-this-year-but-im-drunk-didnt-see-any'],
  ['122', 'Red Dwarf — US Pilot', 'RedDwarfUSPilot1992'],
  ['122', 'Marblehead Manor — Full Dress', 'marblehead-manor-full-dress-episode-7'],
  ['122', 'Mr Bean · Unseen Bean', 'mr-bean-unseen-bean-1995'],
  ['134', 'Halloween III on TNT (Clip)', 'halloween-3-on-tnt-clip'],
  ['134', 'Godzilla King of the Monsters TNT Partial Recording', 'godzilla-king-of-the-monster-tnt-partial-recording'],
  ["125","U.S. Senate","CSPAN2_20120502_160000_U.S._Senate"],
  ["127","Kraft Music Hall — Andy Griffith","KraftMusicHallHostedByMiltonBerleGuestAndyGriffith"],
  ["127","Perry Como — Kraft Music Hall","PerryComokraftMusicHall1959"],
  ["129","RIP Queen Elizabeth","2022-09-09_h3podcast_RIP_Queen_Elizabeth_Keffals_vs_Kiwi_Farms_Harry_Styles_vs_C"],
  ["129","1 Minute Ago: Prince William’s Royal Family Tensions","1-minute-ago-prince-williams-royal-family-tensions-spark-questions-about-king-ch"],
  ["129","University Challenge","1984-04-27-university-challenge-1984-uwist-v-queen-elizabeth-london-program-no-1480p"],
  ["129","George Martin — Larry King / The Roseanne Show","1998-10-26-george-martin-larry-king-the-roseanne-show"],
  ["131","Dracula Hammer Horror Film Anthlogy (1958–1974)","dracula-hammer-horror-film-anthlogy-1958-1974"],
  ["131","House Of Master Vyle Presents — Night Of The Ghoul","house-of-master-vyle-british-horror"],
  ["133","Hanover High School Fall Cabaret Showcase","hpsma-Hanover_High_School_Fall_Cabaret_Showcase_10_15_26-VdDjBjHwL1U"],
  ["133","Dave’s Gone By Interview","daves-gone-by-interview-video-lena-moy-borgen-rabbi-sol-solomon-12-05-2026"],
  ["133","Playwrighting & Directing Styles — Kimberly Patterson","bctvpa-Playwrighting_Directing_Styles_-_Kimberly_Patterson_8-16-23"],
  ["133","The Ultimate RYM Sampler","the-ultimate-rym-sampler-a-taste-of-almost-all-music-genres"],
  ["135","12 Angry Men","12-angry-men_202605"],
  ["135","12 to the Moon","12-to-the-moon"],
  ["135","A Very Long Carriage Ride","a-very-long-carriage-ride-stop-motion"],
  ["135","Madame Web Double Feature Movie Night","7-12-24-aksually-sing-madame-web-double-feature-movie-night-w-prezoh"],
  ["135","31 Days in Marshall North Carolina","31-days-in-marshall-north-carolina"]
];

test('the reproduced film contaminants stay out of browser, relay, and persisted API shelves', async () => {
  const { iaKnownVideoPolicyViolation, qualifyIaFileRecord } = await import('../ia_file_contract.js');
  const { catalogFallbackAllowed } = await import('../realsignal_api_v2_worker.js');
  const relay = vm.createContext({ URL });
  vm.runInContext(readFileSync('afterglow_ais_relay_worker.js', 'utf8').replace('export default', 'const worker=') +
    '\nglobalThis.gate = iaStationQualityGate;', relay);
  const clients = ['desktop', 'mobile'].map(surface => {
    const text = readFileSync('the_dial_' + surface + '.html', 'utf8');
    const state = vm.createContext({ URL });
    const cooking = text.match(/function iaCookingAllowed\(item = \{\}\) \{[\s\S]*?\n\}/)[0];
    vm.runInContext(cooking + '\n' + text.slice(text.indexOf('function iaKnownVideoPolicyViolation('), text.indexOf('function iaProgramDenyTerms(')), state);
    return state;
  });
  for (const [channel, title, sourceIdentifier, fileName = 'video.mp4'] of cases) {
    const row = { title, sourceIdentifier, fileName, identifier: sourceIdentifier + '::' + fileName,
      genreVerified: true, recoveryVerified: true, media: {type:'video',runtime:3600,width:640,height:480,
        url:'https://archive.org/download/'+encodeURIComponent(sourceIdentifier)+'/'+encodeURIComponent(fileName)} };
    assert.equal(iaKnownVideoPolicyViolation(row, { channel }), true, 'file policy: ' + title);
    assert.equal(qualifyIaFileRecord(row,{channel,mediaTypes:['movies']}).accepted,false,'persisted session file: '+title);
    assert.equal(catalogFallbackAllowed(row, { channel, mediaTypes:['movies'] }), false, 'saved catalog: ' + title);
    assert.equal(relay.gate(channel, row), false, 'relay: ' + title);
    for (const client of clients) assert.equal(client.iaKnownVideoPolicyViolation(row, { channel }), true, 'browser: ' + title);
  }
  assert.equal(iaKnownVideoPolicyViolation({title:'Murder à la Mod',sourceIdentifier:'murder-a-la-mod-brian-de-palma-1968'},{channel:111}),false);
  for(const [channel,title] of [['100','Decay (2012)'], ['104','Sita Sings the Blues (2008)'],
    ['107','The Four Horsemen of the Apocalypse (1921)'], ['109','Flash Gordon — Chapter 11'], ['121','BBC Television News — Full Programme'], ['122','Red Dwarf — Series Pilot'], ['154','Highway Patrol — Hypo Bandit'], ['154','Cannon — The Salinas Jackpot'], ['211','Julia Child — The French Chef'], ['213','NASA — Artemis I Mission Highlights'], ['205','Memorial Baptist Church — Sunday Service'], ['125','The Lavender Hill Mob'], ['127','The Chart Show'], ['129','BBC News — The Royal Wedding'], ['131','A Warning to the Curious'], ['133','Jekyll & Hyde — Full Stage Performance'], ['134','Joe Bob Briggs — MonsterVision full broadcast'], ['202','Just for Laughs — Stand-Up'], ['202','UHF (1989)'], ['202','W.C. Fields — The Golf Specialist'], ['227','Top Gear — Classic Cars'], ['227','Jay Leno’s Garage — The Wraith'], ['227','Master Hands'], ['216','The Waking Point'], ['223','Style Wars'], ['223','Rap City — Wu-Tang Clan'], ['223','Breakin’ 2: Electric Boogaloo'], ['241','Community Growth: Crisis and Challenge'], ['242','BBC Planet Earth: Jungles'], ['251','American Masters — Woody Guthrie'], ['501','Lethal Weapon 3 (1992) TV Spot Trailer'], ['508','2003 Bowflex Infomercial'], ['509','17 April 2009 Weather Channel recording'], ['229','Ken Burns’ The Civil War'], ['229','West Coast Oral History'], ['229','American Experience — Radio Bikini'], ['231','American Maker'], ['234','25th Anniversary of the Northridge Earthquake'], ['234','House Oversight Hearing on Natural Disaster Preparedness']]){
    assert.equal(iaKnownVideoPolicyViolation({ title }, {channel}),false,title);
  }
});

test('the same Batman chapter across different uploads has one rotation identity', async () => {
  const { archiveFilmKey } = await import('../ia_movie_programs.js');
  const original = {title:'Batman (1943)', sourceIdentifier:'batman-1943-01.-the-electrical-brain',fileName:'BATMAN (1943) 01. The Electrical Brain.mp4'};
  const colorized = {title:'Batman 1943 Colorized',sourceIdentifier:'batman-1943-colorized',fileName:'01 The Electrical Brain.mp4'};
  assert.ok(archiveFilmKey(original));
  assert.equal(archiveFilmKey(original),archiveFilmKey(colorized));
  assert.notEqual(archiveFilmKey(original),archiveFilmKey({...colorized,fileName:'02 The Bat’s Cave.mp4'}));
});



test('the same film in different Archive cuts cannot occupy two slots', async () => {
  const { archiveFilmKey } = await import('../ia_movie_programs.js');
  const { SessionRotation } = await import('../realsignal_api_rotation.js');
  const { rotationContext } = require('./ia-storage-test-helper.js');
  const row=(source,title,file='feature.mp4')=>({identifier:source+'::'+file,title,year:1990,subject:'hammer horror',
    media:{type:'video',url:'https://archive.org/download/'+source+'/'+encodeURIComponent(file),runtime:5500,width:640,height:480}});
  for(const [channel,a,b] of [
    ['115',row('thereturnofgodzilla1984','The Return of Godzilla (1984)'),row('godzilla-1984-americanized-version','Godzilla 1985')],
    ['117',row('Delbanco_D_1990','Delbanco'),row('Delbanco_D1990_155minextversion','Delbanco — Extended Edition')],
    ['124',row('the-curse-of-the-werewolf-1961','Curse of the Werewolf','The Curse of the Werewolf 1961.mp4'),row('the-curse-of-the-werewolf-1961_202509','The Curse of the Werewolf','The Curse of the Werewolf 1961.mp4')],
    ['125',row('contraband-1940-dvd-srt-kl','Contraband'),row('contraband-blackout-1940-restored-movie-576p-sd','Blackout')],
    ['134',row('a-very-joe-bob-christmas-gremlins','A Very Joe Bob Christmas (Gremlins)'),row('joe-bob-briggs-xmas-part-1-gremlins','Joe Bob Briggs Xmas Part 1 Gremlins')],
    ['134',row('godzilla-vs.-mothra-tnt-full','TNT MonsterVision — Godzilla vs. Mothra'),row('godzilla-vs.-mothra','Godzilla vs. Mothra — TNT MonsterVision — RetroTINK')]
  ]){
    assert.ok(archiveFilmKey(a));
    assert.equal(archiveFilmKey(a),archiveFilmKey(b));
    const rotation=new SessionRotation(rotationContext(),{});
    async function select(recent=[]){
      const response=await rotation.fetch(new Request('https://rotation.internal/select',{method:'POST',
        body:JSON.stringify({stationChannel:channel,requirePlayable:true,playedOnly:true,viewerRecentIds:recent,count:3,
          items:[a,b,row('different',channel==='134'?'MonsterVision — An Unseen Feature (1963)':'An Unseen Feature (1963)','An Unseen Feature 1963.mp4')]})}));
      assert.equal(response.status,200);
      return (await response.json()).items;
    }
    assert.equal((await select()).length,2);
    assert.deepEqual((await select([a.identifier])).map(x=>x.identifier.split('::')[0]),['different']);
  }
});

test('new monster and samurai films and original British sitcom episodes survive cold recovery', () => {
  const relay=vm.createContext({URL});
  vm.runInContext(readFileSync('afterglow_ais_relay_worker.js','utf8').replace('export default','const worker=')+
    '\nglobalThis.policy={orderedIaEmergencySeeds,iaStationQualityGate};',relay);
  const seeds=lane=>relay.policy.orderedIaEmergencySeeds(lane,0)
    .filter(item=>relay.policy.iaStationQualityGate(lane,item));
  const monster=seeds('115'),samurai=seeds('119'),britcom=seeds('122');
  assert.ok(monster.some(x=>x.title==='Gamera: Guardian of the Universe (1995)'&&x.media.runtime>3600));
  assert.ok(monster.some(x=>x.title==='Shin Godzilla (2016)'&&x.media.runtime>3600));
  assert.ok(samurai.some(x=>x.title==='Love and Honor (2006)'&&x.media.runtime>3600));
  assert.ok(samurai.some(x=>x.title==='The Sword of Doom (1966)'&&x.media.runtime>3600));
  assert.ok(new Set(britcom.filter(x=>Number(x.media?.runtime)>=900).map(x=>x.seriesTitle).filter(Boolean)).size>=7);
  const sweeney = seeds('126'), darcy = seeds('134');
  assert.ok(new Set(sweeney.map(item => item.seriesTitle).filter(Boolean)).size >= 5);
  assert.ok(darcy.filter(item => item.media?.runtime > 3000).length >= 18);
  assert.ok(seeds('129').filter(item => item.media?.verification === 'transport').length >= 10);
  assert.ok(seeds('133').filter(item => item.media?.verification === 'transport').length >= 8);
  assert.ok(new Set(seeds('151').filter(item => item.media?.verification === 'transport').map(item => item.seriesTitle)).size >= 7);
  assert.ok(seeds('205').filter(item => item.media?.verification === 'transport').length >= 7);
  assert.ok(seeds('208').filter(item => item.media?.verification === 'transport').length >= 8);
  assert.ok(seeds('216').filter(item => item.media?.verification === 'transport').length >= 5);
  assert.ok(seeds('223').filter(item => item.media?.verification === 'transport').length >= 8);
  assert.ok(seeds('241').length>=15,'Civic Cinema retains its reviewed Archive depth');
  assert.ok(seeds('229').filter(item => item.media && /^American Experience/.test(item.title)).length >= 6);
  assert.ok(seeds('230').filter(item => item.media?.verification === 'transport' && item.media.runtime >= 900).length >= 8);
  assert.ok(seeds('240').filter(item => item.media?.verification === 'transport').length >= 6);
  assert.ok(seeds('220').filter(item => item.seriesId === 'the joy of painting' && item.media?.verification === 'transport').length >= 12);
  assert.ok(seeds('213').filter(item => item.media?.verification === 'transport').length >= 12);
  assert.ok(seeds('211').some(item => /America.s Test Kitchen|Jacques P[eé]pin/i.test(item.title)));
  assert.ok(britcom.some(x=>x.sourceIdentifier==='unseen-bean-1995-uk-vhs'));
  assert.ok(britcom.every(x=>!/\bUS Pilot\b/.test(x.title)&&x.sourceIdentifier!=='mr-bean-unseen-bean-1995'));
});


test('Monster Island uses different creature franchises when it has ready films from several', async () => {
  const { SessionRotation } = await import('../realsignal_api_rotation.js');
  const { rotationContext } = require('./ia-storage-test-helper.js');
  const titles=['Gamera vs. Barugon','Gamera vs. Viras','Gamera: Guardian of the Universe','King Kong Escapes','Rodan'];
  const items=titles.map((title,i)=>({
    identifier:'kaiju-'+i+'::feature.mp4',title,year:1966+i,
    media:{type:'video',url:'https://archive.org/download/kaiju-'+i+'/feature.mp4',runtime:4800,width:640,height:480}
  }));
  for(const params of [
    {stationChannel:'115',requirePlayable:true,playedOnly:true,diversity:{maxPerFamily:1}},
    {mode:'reserve',rules:{channel:'115',requireTransport:false},diversity:{maxPerFamily:1}}
  ]){
    const rotation=new SessionRotation(rotationContext(),{});
    const outcome=await rotation.fetch(new Request('https://rotation.internal/select',{method:'POST',
      body:JSON.stringify({...params,items,count:3})}));
    const result=await outcome.json();
    assert.equal(result.items.filter(x=>x.title.startsWith('Gamera')).length,1);
    assert.equal(result.items.length,3);
  }
});

test('Archive shelves spread ready programs across shows before repeating a family', async () => {
  const { SessionRotation } = await import('../realsignal_api_rotation.js');
  const { rotationContext } = require('./ia-storage-test-helper.js');
  const samples = {
    243: ['Bonanza — Day of Reckoning', 'Bonanza — The Fear Merchants', 'Bonanza — Bitter Water', 'Dragnet — The Human Bomb', 'Meet Corliss Archer — Dexter the Helper'],
    251: ['Club Connect - Consumerism I (S04E18)', 'Club Connect - AIDS Fighters (S06E06)', 'Club Connect - Friendship (S04E07)', 'American Masters — Woody Guthrie', 'Great Performances — The Collection'],
    126: ['The Professionals — Stakeout', 'The Professionals — Klansmen', 'The Professionals — When the Heat Cools Off', 'The Sweeney — Ringer', 'Minder — Bury My Half at Waltham Green'],
    127: ['Top of the Pops 1972', 'TOTP 1979', 'Top of the Pops 1983', 'The Chart Show 1988', 'The Old Grey Whistle Test 1995'],
    130: ['Tottenham Hotspur v Liverpool', 'Spurs v Manchester United', 'Tottenham v Chelsea', 'Celtic vs Rangers', 'Arsenal vs Hull City'],
  };
  for (const [channel, titles] of Object.entries(samples)) {
    const items = titles.map((title, i) => ({ identifier: 'broadcast-' + i + '::feature.mp4', title,
      media: { type: 'video', url: 'https://archive.org/download/broadcast-' + i + '/feature.mp4', runtime: 6600, width: 640, height: 480 } }));
    for (const selection of [{stationChannel: channel, requirePlayable: true, playedOnly: true},
      {mode: 'reserve', rules: {channel, requireTransport: false}}]) {
      const rotation = new SessionRotation(rotationContext(), {});
      const request = new Request('https://rotation.internal/select', { method: 'POST',
        body: JSON.stringify({...selection, items, count: 3}) });
      const result = await (await rotation.fetch(request)).json();
      assert.equal(result.items.length, 3, channel);
      assert.equal(result.items.filter(item => titles.slice(0, 3).includes(item.title)).length, 1, channel);
    }
  }
});

test('the original Digimon Tamers broadcast has one identity across the two collection filenames', async () => {
  const { archiveProgramIdentity } = await import('../realsignal_api_rotation.js');
  const id = 'digimon-digital-monsters-the-complete-seasons-1-4-collection-1999-2003-saban-ent';
  const original = { identifier: id + "::Digimon 3x21 - Jeri's Quest.mp4" };
  const duplicate = { identifier: id + "::Digimon Tamers - 1x21 - Jeri's Quest.mp4" };
  const distinct = { identifier: id + '::Digimon Tamers - 1x34 - Lionheart.mp4' };
  assert.equal(archiveProgramIdentity(original, '151'), archiveProgramIdentity(duplicate, '151'));
  assert.notEqual(archiveProgramIdentity(original, '151'), archiveProgramIdentity(distinct, '151'));
});

test('Sunday Service gives the two verified encodes of one sermon one program identity', async () => {
  const { archiveProgramIdentity, SessionRotation } = await import('../realsignal_api_rotation.js');
  const hd = '01.WithoutChristWeCanDoNothingZacPoonen1080p::Without Christ We Can Do Nothing (1080p).mp4';
  const sd = hd.replaceAll('1080p','720p');
  const other = '02.WithChristWeCanDoEverythingZacPoonen1080p::With Christ We Can Do Everything (1080p).mp4';
  assert.equal(archiveProgramIdentity(hd, '205'), archiveProgramIdentity(sd, '205'));
  assert.notEqual(archiveProgramIdentity(hd, '205'), archiveProgramIdentity(other, '205'));

  const { rotationContext } = require('./ia-storage-test-helper.js');
  const items = [hd, sd, other].map(identifier => {
    const [source, file] = identifier.split('::');
    return { identifier, title: file, media: {
      type: 'video', url: 'https://archive.org/download/' + source + '/' + encodeURIComponent(file),
      runtime: 3462, width: 1280, height: 720,
    } };
  });
  for (const mode of [
    {stationChannel: '205', requirePlayable: true, playedOnly: true, viewerRecentIds: []},
    {mode: 'reserve', rules: {channel: '205', requireTransport: false}},
  ]) {
    const rotation = new SessionRotation(rotationContext(), {});
    const request = new Request('https://rotation.internal/select', {method: 'POST',
      body: JSON.stringify({...mode, count: 3, items})});
    const result = await (await rotation.fetch(request)).json();
    assert.equal(result.items.length, 2);
    assert.equal(result.items.filter(item => [hd, sd].includes(item.identifier)).length, 1);
  }
});

test('Auto Archive admits verified road tests and still rejects a standalone ad', async () => {
  const { catalogFallbackAllowed } = await import('../realsignal_api_v2_worker.js');
  const media = { type: 'video', url: 'https://archive.org/download/top-gear-1977-2001/S01E09.mp4',
    runtime: 1427, width: 640, height: 480, verification: 'transport', verifiedAt: Date.now() };
  const episode = { identifier: 'top-gear-1977-2001::S01E09.mp4', fileName: 'S01E09.mp4',
    title: 'Top Gear — Series 1, Episode 9', subject: 'automotive road test', media };
  const rules = { channel: '227', iaRepair: true, mediaTypes: ['movies'], denyTerms: ['ad', 'racing'], themeTerms: ['top gear'] };
  assert.equal(catalogFallbackAllowed(episode, rules), true);
  assert.equal(catalogFallbackAllowed({ ...episode, title: 'Top Gear ad compilation' }, rules), false);
});
