const assert=require('node:assert/strict');
const {test}=require('node:test');
let sports={};try{sports=require('../assets/sports-programs.js');}catch{}
const race=(id,title,extra={})=>({identifier:id,id,title,runtime:7200,media:{type:'video',url:'https://archive.org/download/'+id+'/race.mp4',runtime:7200},...extra});
const game=(id,day,teams,extra={})=>race(id,'NBA '+day+' '+teams+' Full Game',extra);

test('sports behavior stays limited to the existing sports profiles',()=>{
 assert.equal(typeof sports.describe,'function');
 assert.equal(sports.enabled(50),false);assert.equal(sports.enabled(12),false);
 for(const channel of [51,52,56,60,70,78,83,84,'nascar-classics'])assert.equal(sports.enabled(channel),true);
 assert.equal(sports.describe(race('film','Daytona 500 1990'),12).eventId,'');
});
test('Archive and official NASCAR copies identify the same race',()=>{
 assert.equal(typeof sports.describe,'function');
 const a=sports.describe(race('ia-a','Daytona 500 — Full Broadcast (1990)'),54);
 const b=sports.describe(race('nascar:b','Daytona 500 1990 — Full Race Broadcast',{provider:'NASCAR Classics',officialReplay:true}),'nascar-classics');
 assert.ok(a.eventId);assert.equal(a.eventId,b.eventId);
 assert.notEqual(a.eventId,sports.describe(race('other','Daytona 500 1991 Full Race'),54).eventId);
});
test('selected episodes, dates, parts and formats retain distinct identities',()=>{
 assert.equal(typeof sports.describe,'function');
 const child=race('season::1991 Daytona 500 Full Race.mp4','NASCAR 1990-1992 complete collection',{fileName:'1991 Daytona 500 Full Race.mp4'});
 assert.equal(sports.describe(child,54).year,1991);
 const a=game('a','1998-06-14','Chicago Bulls vs Utah Jazz'),b=game('b','1998-06-14','Utah Jazz vs Chicago Bulls');
 assert.equal(sports.describe(a,58).eventId,sports.describe(b,58).eventId);
 assert.notEqual(sports.describe(a,58).eventId,sports.describe(game('c','1998-06-12','Chicago Bulls vs Utah Jazz'),58).eventId);
 assert.equal(sports.describe(game('year-only','1998','Chicago Bulls vs Utah Jazz'),58).eventId,'','a season cannot identify one matchup');
 assert.notEqual(sports.describe(race('p1','1990 Daytona 500 Full Race Part 1'),54).eventId,sports.describe(race('p2','1990 Daytona 500 Full Race Part 2'),54).eventId);
 assert.equal(sports.describe(race('doc','Daytona 500 1990 Documentary'),54).eventId,'');
 const card=sports.describe(race('ufc','UFC 100 Full Event'),56),bout=sports.describe(race('fight','UFC 100 Brock Lesnar vs Frank Mir Full Fight'),56);
 assert.ok(card.eventId);assert.notEqual(card.eventId,bout.eventId);
 const genericFile=race('tape::broadcast.mp4','Daytona 500 1990 Full Race',{fileName:'broadcast.mp4'});
 assert.equal(sports.describe(genericFile,54).eventId,sports.describe(race('other-copy','Daytona 500 1990 Full Race'),54).eventId);
});
test('upload dates and broad collections do not manufacture event identities',()=>{
 assert.equal(typeof sports.describe,'function');
 for(const item of [race('a','NBA complete games',{uploadDate:'1998-06-14'}),race('b','NFL 1990 games and recordings'),race('c','UFC compilation and highlights')])assert.equal(sports.describe(item,53).eventId,'');
});
test('generic split filenames and Formula series remain distinct events',()=>{
 const part=n=>race('race::Part '+n+'.mp4','Daytona 500 1990 Full Race');
 assert.notEqual(sports.key(part(1),54),sports.key(part(2),54));
 const formula=n=>race('formula'+n,'2023 Formula '+n+' British Grand Prix Full Race');
 assert.notEqual(sports.key(formula(1),54),sports.key(formula(2),54));
});
test('reselecting a cached sports shelf preserves verified recovery inventory',()=>{
 const a=race('a','Daytona 500 1990 Full Race'),b=race('b','Daytona 500 1990 Full Race');
 const shelf=sports.select([a,b],{channel:54,count:5});
 const restored=sports.select(shelf,{channel:54,count:5});
 assert.equal(restored[0].sportsCopies.length,1);
 assert.equal(restored[0].sportsCopies[0].identifier,'b');
});
test('race sessions remain separate and Super Bowl numbering has one identity',()=>{
 const full=sports.describe(race('r','2023 Canadian Grand Prix Full Race'),54);
 const qualifying=sports.describe(race('q','2023 Canadian Grand Prix Qualifying Full Broadcast'),54);
 const sprint=sports.describe(race('s','2023 Canadian Grand Prix Sprint Race Full Broadcast'),54);
 assert.notEqual(full.eventId,qualifying.eventId);assert.notEqual(full.eventId,sprint.eventId);
 const roman=sports.describe(race('sb-a','Super Bowl XX Full Game'),51),numeric=sports.describe(race('sb-b','Super Bowl 20 Complete Game'),51);
 assert.ok(roman.eventId);assert.equal(roman.eventId,numeric.eventId);
 assert.equal(sports.describe(game('invalid','1998-02-31','Chicago Bulls vs Utah Jazz'),58).eventId,'');
});
test('Masters round identities group annual broadcast copies without merging rounds or films',()=>{
 const first=sports.describe(race('a','1969 Masters Tournament Final Round Broadcast'),71);
 assert.ok(first.eventId);
 assert.equal(first.eventId,sports.describe(race('b','Masters Final Round Broadcast 1969'),71).eventId);
 assert.notEqual(first.eventId,sports.describe(race('c','1969 Masters Third Round Broadcast'),71).eventId);
 assert.equal(sports.describe(race('film','1969 Masters Official Film Documentary'),71).eventId,'');
 assert.equal(sports.describe(race('other','1969 Masters of Magic Final Round Broadcast'),71).eventId,'');
});
test('shelves group duplicate events while preserving full recovery records and inventory',()=>{
 assert.equal(typeof sports.select,'function');
 const a=race('a','Daytona 500 1990 Full Race'),b=race('b','Daytona 500 1990 Full Race'),c=race('c','1991 Indianapolis 500 Full Race');
 const inventory=[a,b,c],before=JSON.stringify(inventory),shelf=sports.select(inventory,{channel:54,count:5});
 assert.equal(shelf.length,2);assert.equal(JSON.stringify(inventory),before);
 const daytona=shelf.find(i=>sports.describe(i,54).eventId===sports.describe(a,54).eventId);
 assert.equal(daytona.sportsCopies.length,1);assert.equal(daytona.sportsCopies[0].identifier,'b');
 assert.equal(daytona.sportsCopies[0].media.url,b.media.url);
 assert.equal(sports.select([race('x','Unknown basketball game'),race('y','Unknown basketball game')],{channel:58,count:5}).length,2);
});
test('The Octagon keeps MMA promotions and kickboxing distinct and groups only equivalent cards',()=>{
 const k1=race('k1','K-1 World Grand Prix 2001 Semifinals in Las Vegas');
 const ufc=race('ufc272','UFC 272 — Colby Covington vs Jorge Masvidal');
 const ufcCopy=race('ufc272-copy','UFC 272 Main Card');
 const prelims=race('ufc272-prelims','UFC 272 Preliminary Card');
 const bout=race('ufc272-bout','UFC 272 Colby Covington vs Jorge Masvidal Full Fight',{runtime:1800,media:{type:'video',runtime:1800}});
 assert.equal(sports.describe(k1,52).competition,'k1');
 assert.equal(sports.describe(k1,53).sport,'mma');
 assert.equal(sports.key(ufc,52),'sports:ufc:272');
 assert.equal(sports.key(ufc,52),sports.key(ufcCopy,52));
 assert.notEqual(sports.key(prelims,52),sports.key(ufc,52));
 assert.notEqual(sports.key(bout,52),sports.key(ufc,52));
});
test('Auto Racing recognizes the series behind sparse Archive filenames',()=>{
 const nascar=race('01-1990-daytona-500-full-broadcast::03 1990 GM Goodwrench 500.mp4','GM Goodwrench 500 (1990)');
 const f1=race('2024-01-26-20-39-59::2024-01-26 20-39-59.ia.mp4','2023 Formula One Canadian Grand Prix Full Race');
 const imsa=race('imsa','2011 Baltimore Grand Prix ALMS Full Race');
 assert.equal(sports.describe(nascar,54).competition,'nascar');
 assert.equal(sports.describe(imsa,54).competition,'imsa');
 assert.equal(sports.describe(f1,54).year,2023);
 assert.equal(sports.describe(imsa,53).sport,'racing');
 assert.equal(sports.select([nascar,imsa],{channel:54,count:1,history:[nascar]})[0].id,'imsa');
});

test('the combined wrestling channel gives derby a turn after three wrestling cards',()=>{
 const history=['WCW Monday Nitro','WWF Shotgun Saturday Night','NJPW Pro Wrestling Full Show'].map((title,i)=>race('watched'+i,title));
 const wrestling=race('fresh-wrestling','Wrestling Society X Episode 2');
 const derby=race('fresh-derby','Roller Derby: Old Capitol City vs Minnesota (2015)');
 assert.equal(sports.select([wrestling,derby],{channel:55,count:1,history})[0].id,'fresh-derby');
 assert.equal(sports.select([wrestling],{channel:55,count:1,history})[0].id,'fresh-wrestling');
});
test('Friday Night Fights groups reviewed copies of the same bout and keeps rematches distinct',()=>{
 const first=race('schmeling-radio','Max Schmeling vs Joe Louis',{year:1936});
 const copy=race('schmeling-tv','Joe Louis versus Max Schmeling (1936)');
 const rematch=race('rematch','Joe Louis vs Max Schmeling (1938)');
 const another=race('benitez','Wilfred Benitez vs Roberto Durán (1982)');
 const anotherCopy=race('duran','Roberto Duran vs Wilfredo Benitez',{year:1982});
 assert.equal(sports.key(first,56),sports.key(copy,56));
 assert.notEqual(sports.key(first,56),sports.key(rematch,56));
 assert.equal(sports.key(another,56),sports.key(anotherCopy,56));
 const selected=sports.select([first,copy,rematch],{channel:56,count:2,history:[first]});
 assert.deepEqual(selected.map(item=>item.id),['rematch']);
});
test('Gridiron plays another ready game before the Camellia Bowl files that needed repeated startup recovery',()=>{
 const title='2018 Week 16 - Camellia Bowl - Georgia Southern vs Eastern Michigan';
 const tv=race('2018Week16GeorgiaSouthernVsEasternMichigan::tv.mp4',title,{eventDate:'2018-12-15'});
 const radio=race('2018week16georgiasouthernvseasternmichigangsradio::radio.mp4',title+' (GS Radio)',{eventDate:'2018-12-15'});
 const rival=race('other-bowl','2012 Rose Bowl Oregon vs Wisconsin Full Game');
 assert.equal(sports.key(radio,57),sports.key(tv,57));
 const selected=sports.select([radio,tv,rival],{channel:57,count:2});
 assert.equal(selected[0].id,rival.id);
 assert.equal(sports.key(selected[1],57),sports.key(tv,57));
 assert.equal(selected[1].sportsCopies.length,1);
});
test('Hard Count balances franchise retrospectives without merging their separate programs',()=>{
 const old=race('world-champs','New York Giants Yearbook: World Champions (1986)');
 const next=race('bound','New York Giants Yearbook: Bound for Glory (1985)');
 const history=race('forever','Giants Forever: History of the New York Giants (1988)');
 const newYorkOther=race('true-blue','New York Giants Yearbook: True Blue (1990)');
 const other=race('strike-force','NFL Films: Strike Force (1989)');
 assert.equal(sports.describe(old,51).programFamily,'nfl:giants');
 assert.equal(sports.describe(history,51).programFamily,'nfl:giants');
 assert.notEqual(sports.key(next,51),sports.key(history,51));
 const chosen=sports.select([next,history,newYorkOther,other],{channel:51,count:4,history:[old]});
 assert.equal(chosen[0].identifier,'strike-force');
 assert.equal(chosen.length,4);
});

test('Hard Count separates the parts of one Super Bowl highlights tape when other games are available',()=>{
 const parts=[1,2,3].map(n=>race('nfl-network-'+n,'Super Bowl Highlights Recording (2008) · Part '+n));
 assert.ok(parts.every(item=>sports.describe(item,51).programFamily==='nfl:super-bowl-highlights-recording'));
 const game=race('super-bowl-xii','Super Bowl XII: Cowboys vs. Broncos (1978)');
 const slate=sports.select([...parts,game],{channel:51,count:3,history:[parts[0]]});
 assert.equal(slate[0].identifier,'super-bowl-xii');
 assert.equal(slate.length,3);
});

test('rotation spreads competitions, participants and eras without hiding sparse inventory',()=>{
 assert.equal(typeof sports.select,'function');
 const rows=[game('a','1998-01-01','Chicago Bulls vs Utah Jazz'),game('b','1998-01-02','Chicago Bulls vs Detroit Pistons'),game('c','2016-01-01','Golden State Warriors vs Cleveland Cavaliers'),race('d','UFC 100 Full Event')];
 const first=sports.select(rows,{channel:53,count:3,history:[rows[0]]});
 assert.notEqual(first[0].id,'a');assert.notEqual(first[0].id,'b');assert.ok(first.some(i=>i.id==='d'));assert.ok(first.some(i=>i.id==='c'));
 assert.equal(sports.select([rows[0],rows[1]],{channel:58,count:5}).length,2);
 assert.deepEqual(sports.select(rows,{channel:12,count:3}),rows.slice(0,3));
});
test('recovery retries a complete matching record, is bounded and cancels on another tune',async()=>{
 assert.equal(typeof sports.recovery,'function');
 const a=race('a','Daytona 500 1990 Full Race'),b=race('b','Daytona 500 1990 Full Race'),bad=race('bad','Daytona 500 1991 Full Race');a.sportsCopies=[bad,b];
 const calls=[],r=sports.recovery(a,{channel:54,isCurrent:()=>true,play:async item=>{calls.push(item);return item.id==='b';}});
 assert.equal(await r.start(),true);assert.deepEqual(calls.map(x=>x.id),['a','b']);assert.equal(calls[1].media.url,b.media.url);
 let active=true;const calls2=[],old=sports.recovery(a,{channel:54,isCurrent:()=>active,play:async item=>{calls2.push(item.id);active=false;return false;}});
 assert.equal(await old.start(),false);assert.deepEqual(calls2,['a']);
 const many=race('many','Daytona 500 1990 Full Race');many.alts=Array.from({length:9},(_,i)=>'https://ia80000'+i+'.us.archive.org/0/items/many/race.mp4');
 let attempts=0;assert.equal(await sports.recovery(many,{channel:54,isCurrent:()=>true,play:async()=>{attempts++;return false;}}).start(),false);assert.equal(attempts,3);
});
test('midstream recovery requires matching file timelines and ignores stale callbacks',async()=>{
 assert.equal(typeof sports.recovery,'function');
 const hash='a'.repeat(32),a=race('a','Daytona 500 1990 Full Race'),b=race('b','Daytona 500 1990 Full Race');
 a.media.md5=hash;b.media.md5=hash;
 const edited=race('edited','Daytona 500 1990 Full Race',{runtime:6000,media:{type:'video',url:'https://archive.org/download/edited/race.mp4',runtime:6000}});a.sportsCopies=[edited,b];
 const plays=[];let failed=0;const r=sports.recovery(a,{channel:54,isCurrent:()=>true,play:async(item,control)=>{plays.push({item,control});return true;},onExhausted:()=>{failed++;}});
 assert.equal(await r.start(),true);await plays[0].control.onFailure(120,7200);
 assert.equal(plays.length,2);assert.equal(plays[1].item.id,'b');assert.equal(plays[1].control.seekSeconds,120);
 await plays[0].control.onFailure(121,7200);assert.equal(plays.length,2);
 await plays[1].control.onFailure(123,7200);assert.equal(failed,1);
});
test('Ice Time groups alternate Stanley Cup and historical All-Star recordings by game', () => {
 const row = (id, title) => ({ identifier: id, title, runtime: 7200 });
 const game = row('cbc', '2009 Stanley Cup Finals - Game 7');
 const copy = row('nbc', 'NHL Stanley Cup Final Game 7 (2009) - Pittsburgh at Detroit');
 const other = row('earlier', '2009 Stanley Cup Finals - Game 6');
 assert.equal(sports.key(game, 60), sports.key(copy, 60));
 assert.notEqual(sports.key(game, 60), sports.key(other, 60));
 assert.equal(sports.key(row('first', '1989 NHL All-Star Game, CBC Television'), 60),
  sports.key(row('second', 'NHL All Star Game 1989 (Full Game)'), 60));
 assert.notEqual(sports.key(row('skills', '1989 NHL All-Star Game Skills Competition'), 60), sports.key(row('first', '1989 NHL All-Star Game'), 60));
 assert.notEqual(sports.key(row('new-one', '2020 NHL All-Star Game'), 60), sports.key(row('new-two', '2020 NHL All-Star Game'), 60));
});
test('Hardwood chooses an available basketball game after a recent documentary', () => {
 const item = (id, title) => ({identifier:id, title, runtime:5400, media:{url:'https://archive.org/download/'+id+'/item.mp4'}});
 const earlier = item('previous', '1998 ACC Basketball Tournament Documentary');
 const second = item('another', '2001 ACC Basketball Tournament Documentary');
 const game = item('played-copy', '1982 NCAA Basketball Championship Full Game');
 const priorGame = item('prior-game', '1980 NCAA Basketball Championship Full Game');
 assert.equal(sports.select([second, game], {channel:58, count:1, history:[priorGame, priorGame, priorGame, earlier]})[0].identifier, game.identifier);
 assert.equal(sports.select([second], {channel:58, count:1, history:[priorGame, priorGame, priorGame, earlier]})[0].identifier, second.identifier);
});

test('The Fairway gives other tournaments a turn even with decades of Masters inventory',()=>{
 const masters=[1969,1972,1986,1994,2003,2014].map(y=>race('masters-'+y,y+' Masters Tournament Final Round Broadcast'));
 const other=[race('ryder','1993 Ryder Cup Golf Broadcast'),race('open','2006 Open Championship Golf Broadcast')];
 const opening=sports.select(masters.concat(other),{channel:71,count:5});
 assert.ok(opening.some(p=>p.id==='ryder'));
 assert.ok(opening.some(p=>p.id==='open'));
 assert.equal(sports.describe(other[0],71).competition,'golf-ryder-cup');
});

test('Racquet Club gives Olympic badminton, table tennis and tennis their own turns',()=>{
 const tennis=Array.from({length:8},(_,i)=>race('school-'+i,'Boys Tennis: School '+i+' vs Attleboro'));
 const other=[race('badminton','London 2012 Badminton Mixed Doubles'),race('table-tennis','London 2012 Table Tennis Team Gold Medal Match'),race('wimbledon','Wimbledon 2005 Men’s Final')];
 const opening=sports.select(tennis.concat(other),{channel:72,count:5});
 for(const program of other)assert.ok(opening.some(p=>p.id===program.id),program.title);
 assert.equal(sports.describe(other[0],72).competition,'racquet-badminton');
 assert.equal(sports.describe(other[1],72).competition,'racquet-table-tennis');
});
