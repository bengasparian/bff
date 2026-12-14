/* BFS player cards. Every player has two, and each links to the other:
   - the profile card, #p/<sport>/<id>: who the player is, this season, the splits and career, the game log, honors, news, and where
     the player stands in BFS's award races and ESPN's league ranks. Opened from scores, box scores, leaders, team pages, stories and search.
   - the fantasy card: #pl/<sport>/<id> for the NBA, NHL and MLB (built here), #players/<id> for the NFL (the NFL tools). Opened
     from the fantasy sections: value, projection and how it is built, the week ahead, form, fantasy game log and matchups.
   Profile data comes live from ESPN's public athlete pages (the same source as the box scores); fantasy numbers are BFS's. */
(()=>{const B=BFS,SP=B.SP,E=BFSC.esc,fmt=BFSC.fmt;
const API=(sp,id,x='')=>`https://site.web.api.espn.com/apis/common/v3/sports/${SP[sp].e}/athletes/${encodeURIComponent(id)}${x}`;
const MEMO={};
async function J(u){if(MEMO[u])return MEMO[u];const p=(async()=>{try{const c=new AbortController(),t=setTimeout(()=>c.abort(),9000);const r=await fetch(u,{signal:c.signal});clearTimeout(t);return r.ok?await r.json():null}catch(e){return null}})();MEMO[u]=p;const v=await p;if(!v)delete MEMO[u];return v}
const FANT=['nba','nhl','mlb'];
const NFLAB={WSH:'WAS',LAR:'LA'};
const teamKey=(sp,t)=>!t?null:sp==='nfl'?(NFLAB[t.abbreviation]||t.abbreviation):String(t.id);
// the NFL tools key players by their NFL id; ESPN ids map to them through each player's eid
function nflByEid(eid){if(typeof PI==='undefined')return null;for(const k in PI){const p=PI[k];if(p&&String(p.eid)===String(eid))return k}return null}
async function fantasyHref(sp,id){if(sp==='nfl'){const g=nflByEid(id);return g?`#players/${g}`:null}
 if(!FANT.includes(sp))return null;const F=await B.data(sp+'_fantasy');return F&&F.players.some(p=>String(p.id)===String(id))?`#pl/${sp}/${id}`:null}
B.profileHref=(sp,id)=>`#p/${sp}/${id}`;
const star=(k,key,what)=>B.starBtn?B.starBtn(k,key,what):'';
const ago=iso=>{const m=(Date.now()-new Date(iso))/6e4;return !isFinite(m)?'':m<60?`${Math.max(1,Math.round(m))} min ago`:m<1440?`${Math.round(m/60)} hr ago`:`${Math.round(m/1440)} d ago`};
const learn=(t,ps)=>`<aside class="blearn"><b>${E(t)}</b>${ps.map(p=>`<p>${p}</p>`).join('')}</aside>`;

// ---------------------------------------------------------------- the game log (both cards)
const GLC=(sp,lab)=>sp==='nba'||sp==='wnba'||sp==='ncaam'?['MIN','PTS','REB','AST','STL','BLK','TO','FG','3PT']:sp==='nhl'?(lab.includes('SA')||lab.includes('GA')?['GA','SA','SV','SV%','TOI']:['G','A','PTS','+/-','S','PIM','PPG','TOI/G'])
 :sp==='mlb'?(lab.includes('IP')?['IP','H','R','ER','BB','K','HR','ERA']:['AB','R','H','HR','RBI','BB','SO','SB','AVG']):null;
// ESPN's default NBA points scoring, from a game-log line: PTS + 3PM + 2·FGM − FGA + FTM − FTA + REB + 2·AST + 4·STL + 4·BLK − 2·TO
function nbaFP(lab,st){const v=k=>{const i=lab.indexOf(k);return i<0?null:st[i]};const mk=s=>{const m=String(s||'').match(/^(\d+)-(\d+)$/);return m?[+m[1],+m[2]]:null};
 const fg=mk(v('FG')),tp=mk(v('3PT')),ft=mk(v('FT'));const n=k=>{const x=parseFloat(v(k));return isFinite(x)?x:null};
 if(!fg||!tp||!ft||[n('PTS'),n('REB'),n('AST'),n('STL'),n('BLK'),n('TO')].some(x=>x==null))return null;
 return n('PTS')+tp[0]+2*fg[0]-fg[1]+ft[0]-ft[1]+n('REB')+2*n('AST')+4*n('STL')+4*n('BLK')-2*n('TO')}
async function gameLog(sp,id,fantasy){const j=await J(API(sp,id,'/gamelog'));if(!j)return '';
 const lab=j.labels||[],EV=j.events||{},stp=(j.seasonTypes||[]).find(x=>/regular/i.test(x.displayName||''))||(j.seasonTypes||[])[0];if(!stp||!lab.length)return '';
 const rows=[];(stp.categories||[]).forEach(c=>(c.events||[]).forEach(e=>{if(e&&e.eventId&&Array.isArray(e.stats))rows.push(e)}));if(!rows.length)return '';
 const want=GLC(sp,lab),cols=(want?want.map(k=>lab.indexOf(k)).filter(i=>i>=0):lab.map((_,i)=>i)).slice(0,10);const last=rows.slice(0,10);
 const fp=fantasy&&sp==='nba'?last.map(e=>nbaFP(lab,e.stats)):null;
 const chart=fp&&fp.every(x=>x!=null)?BFSC.draw({type:'bars',title:'Fantasy points, game by game',y:'fantasy points',bars:last.slice().reverse().map((e,i)=>{const g=EV[e.eventId]||{};return {x:g.gameDate?new Date(g.gameDate).toLocaleDateString(undefined,{month:'short',day:'numeric'}):'',v:fp[last.length-1-i],hi:false,tip:`${g.atVs||''} ${(g.opponent||{}).abbreviation||''} ${g.gameResult||''} ${g.score||''}`}})}):'';
 return `<section class="panel plx"><h3>Last ${last.length} games <small class="bmut">${E(stp.displayName||'')}</small></h3>${chart}<div class="btw"><table class="bxt"><thead><tr><th>Date</th><th>Opp</th><th>Result</th>${fp?'<th title="ESPN default points scoring">FPTS</th>':''}${cols.map(i=>`<th>${E(lab[i])}</th>`).join('')}</tr></thead><tbody>${last.map((e,r)=>{const g=EV[e.eventId]||{},o=g.opponent||{};
  return `<tr><td>${g.gameDate?E(new Date(g.gameDate).toLocaleDateString(undefined,{month:'numeric',day:'numeric'})):''}</td><td>${E((g.atVs||'')+' '+(o.abbreviation||''))}</td><td class="${g.gameResult==='W'?'bxw':g.gameResult==='L'?'bxl':''}">${E((g.gameResult||'')+' '+(g.score||''))}</td>${fp?`<td><b>${fp[r]==null?'–':fmt(fp[r],1)}</b></td>`:''}${cols.map(i=>`<td>${E(e.stats[i]??'')}</td>`).join('')}</tr>`}).join('')}</tbody></table></div>
  ${fp?'<p class="bmut">FPTS: fantasy points in ESPN\'s default scoring (points 1, three-pointers 1, field goals made 2 and missed −1, free throws made 1 and missed −1, rebounds 1, assists 2, steals 4, blocks 4, turnovers −2).</p>':''}</section>`}

// ---------------------------------------------------------------- advanced stats (profile card)
// [label, what it means, format: 'p1' = percent from a share, 'p0' = already a percent, 's' = signed, 'n' = plain number; digits; BFS-made?]
const ADV={
 bpm:['BPM','Box Plus/Minus: points per 100 possessions the player adds over an average player, estimated from his box scores with Basketball-Reference\'s BPM 2.0 method. 0 is average, +5 is All-Star level, +10 is MVP level, −2 is replacement level.','s',1],
 obpm:['Offensive BPM','The offensive half of BPM: points per 100 possessions added on offense.','s',1],
 dbpm:['Defensive BPM','The defensive half of BPM (BPM minus offensive BPM). Box scores only see blocks, steals and rebounds, so this is the roughest of the three.','s',1],
 vorp:['VORP','Value Over Replacement Player: (BPM + 2) × the share of his team\'s minutes he played × the share of the season played so far. It counts total value, so it rewards staying on the floor. Around 2.7 wins per VORP point.','n',1],
 ts:['True shooting %','Points per shooting chance: points ÷ (2 × (field-goal attempts + 0.44 × free-throw attempts)). It counts threes and free throws, so it is the fairest one-number shooting stat.','p1',1],
 efg:['Effective FG %','Field-goal % with each made three counted as 1.5 makes (a three is worth 1.5 twos).','p1',1],
 usg:['Usage %','The share of his team\'s possessions he finishes with a shot, free throws or a turnover while he is on the floor. 20% is average; stars sit near 30%.','p0',1],
 astp:['Assist %','The share of his teammates\' made baskets he assisted while on the floor.','p0',1],
 trbp:['Rebound %','The share of all available rebounds (both teams\' misses) he grabbed while on the floor.','p0',1],
 sva:['BFS Shot Value Added (per 100)','A BFS stat. Points he scores per 100 possessions beyond what a league-average shooter would score on the same number of shot attempts (field goals + 0.44 × free throws). It joins volume and efficiency: big numbers need both.','s',1,1],
 sva_tot:['BFS Shot Value Added (season)','The same BFS stat for the whole season: points scored minus what a league-average shooter scores on his shot attempts.','s',0,1],
 epa_db:['EPA per dropback','Expected Points Added on each pass attempt or sack. EPA compares the down, distance and field position before and after the play: a 3rd-and-8 conversion is worth more than a 2-yard checkdown. 0.10 is good, 0.20+ is elite.','s',2],
 cpoe:['CPOE','Completion % Over Expected: how much more often his passes are caught than an average QB\'s would be on the same throws (depth, location, pressure). +3 is very good.','s',1],
 anya:['ANY/A','Adjusted Net Yards per Attempt: (pass yards + 20 × TD − 45 × INT − sack yards) ÷ (attempts + sacks). Yards per throw with touchdowns, interceptions and sacks priced in.','n',1],
 adot:['Average depth of target','How far past the line of scrimmage his passes travel in the air, on average.','n',1],
 sack_rate:['Sack rate','Sacks per dropback. Lower is better (the percentile is flipped). Part line, part quarterback.','p0',1],
 epa_car:['EPA per carry','Expected Points Added on each run. Most runs lose expected points, so anything above 0 is very good.','s',2],
 ypc:['Yards per carry','Rushing yards ÷ carries.','n',1],
 tgt_sh:['Target share','The share of his team\'s targets thrown his way in the games he played.','p1',1],
 ay_sh:['Air yards share','The share of his team\'s air yards (yards thrown past the line before the catch) aimed at him.','p1',1],
 wopr:['WOPR','Weighted Opportunity Rating: 1.5 × target share + 0.7 × air yards share. The best one-number measure of a receiver\'s role; 0.7+ is an alpha.','n',2],
 racr:['RACR','Receiver Air Conversion Ratio: receiving yards ÷ air yards targeted at him. Above 1 means he adds yards after the catch or catches deep balls at a high rate.','n',2],
 rec_adot:['Average depth of target','How far downfield he is targeted, on average.','n',1],
 epa_tgt:['EPA per target','Expected Points Added each time he is targeted, including incompletions.','s',2],
 yac_rec:['YAC per catch','Yards after the catch per reception.','n',1],
 catch:['Catch rate','Catches ÷ targets.','p0',1],
 epar:['BFS EPA Over Replacement','A BFS stat, the NFL\'s answer to VORP: his total EPA minus what a replacement-level player at his position (the 20th percentile of this season\'s regulars in EPA per play) would add on the same number of plays.','s',0,1],
 havoc:['BFS Havoc plays','A BFS count of drive-wrecking plays: sacks + tackles for loss + interceptions + passes defended + forced fumbles.','n',0,1],
 havoc_g:['BFS Havoc plays per game','Havoc plays ÷ games played.','n',2,1],
 qbh_g:['QB hits per game','Hits on the quarterback as (or just after) he throws, per game. Pressure that the sack total misses.','n',2],
 p60:['Points per 60','Points per 60 minutes on the ice. It removes ice time from the comparison.','n',2],
 g60:['Goals per 60','Goals per 60 minutes on the ice.','n',2],
 s60:['Shots per 60','Shots on goal per 60 minutes on the ice.','n',1],
 shp:['Shooting %','Goals ÷ shots on goal. League average is about 10%; very high numbers tend to come down.','p0',1],
 toi:['Ice time a game','Minutes on the ice per game: how much his coach trusts him.','n',1],
 hit60:['Hits per 60','Body checks per 60 minutes.','n',1],
 blk60:['Blocks per 60','Shots blocked per 60 minutes.','n',1],
 fo:['Faceoff %','Faceoffs won ÷ faceoffs taken (the average of his game-by-game rates).','p0',1],
 por82:['BFS Points Over Replacement /82','A BFS stat: points per 60 above a replacement-level player at his position (the 20th percentile of regular forwards or defensemen), times his minutes a game, over an 82-game season.','s',1,1],
 svp:['Save %','Saves ÷ shots against.','n',3],
 essv:['Even-strength save %','Save % at 5-on-5 and other even strength. It strips out power plays, where shots are harder, so it is fairer between goalies.','n',3],
 gsaa:['Goals saved above average','Goals he kept out compared with a league-average save % on the same number of shots.','s',1],
 gsaa60:['GSAA per 60','Goals saved above average per 60 minutes.','s',2],
 gaa:['Goals against average','Goals allowed per 60 minutes. Lower is better (the percentile is flipped); it depends on the defense in front of him too.','n',2]};
const SHORT={sva:'Shot value /100',sva_tot:'Shot value (yr)',epar:'EPA over repl.',por82:'Pts over repl.',havoc_g:'Havoc a game',havoc:'Havoc plays',epa_db:'EPA/dropback',obpm:'Off. BPM',dbpm:'Def. BPM',ts:'True shooting',efg:'Effective FG',essv:'Even-str. SV%',gsaa60:'GSAA/60',rec_adot:'Depth of target',tgt_sh:'Target share',ay_sh:'Air yards share',qbh_g:'QB hits a game',sack_rate:'Sack rate',hit60:'Hits/60',blk60:'Blocks/60',toi:'TOI a game',adot:'Depth of target',yac_rec:'YAC a catch',epa_car:'EPA/carry',epa_tgt:'EPA/target'};
const HDEC={'GP':0,'PTS':0,'BFS SVA':0,'BFS EPA-R':0,'Havoc':0,'EPA/play':2,'WOPR':2,'P/60':2};
const hfmt=(c,v)=>{if(v==null)return '–';if(typeof v!=='number')return String(v);if(c==='TS%')return fmt(100*v,1);if(c==='CPOE / Tgt share')return Math.abs(v)<1?fmt(100*v,1)+'%':BFSC.sgn(v,1);const d=HDEC[c];return d==null?fmt(v,1):fmt(v,d)};
const ord=n=>{const t=n%100,u=n%10;return n+(t>=11&&t<=13?'th':u===1?'st':u===2?'nd':u===3?'rd':'th')};
const advFmt=(k,v)=>{const d=ADV[k];if(!d||v==null)return '–';const [,,f,n]=d;return f==='p1'?fmt(100*v,n)+'%':f==='p0'?fmt(v,n)+'%':f==='s'?BFSC.sgn(v,n):fmt(v,n)};
function advBlock(sp,A,id){const p=A&&A.players&&A.players[String(id)];if(!p||!p.s)return '';
 const ks=Object.keys(p.s).filter(k=>ADV[k]),pc=ks.filter(k=>p.s[k][1]!=null);
 return `<section class="panel plx pfadv"><h3>Advanced <small class="bmut">${E(A.season||'')}${p.pos?` · ${E(p.pos)}`:''}</small></h3>
  <div class="bstat pfst">${ks.map(k=>`<div class="${ADV[k][4]?'bfsst':''}"><small>${E(ADV[k][0])}${ADV[k][4]?' <em class="bfstag">BFS</em>':''}</small><b>${advFmt(k,p.s[k][0])}</b>${p.s[k][1]!=null?`<small>${ord(p.s[k][1])} percentile</small>`:''}</div>`).join('')}</div>
  ${pc.length>=3?BFSC.draw({type:'pctl',title:`Percentile among ${p.pos?E(p.pos)+'s':'regulars'} this season`,rows:pc.map(k=>({k:SHORT[k]||ADV[k][0].replace(/^BFS /,''),v:p.s[k][1]})),note:'50 = the middle regular. Higher is always better (stats where low is good are flipped).'}):`<p class="bmut">${p.q?'':'Not enough playing time yet for percentiles ('+E(A.qual||'regulars only')+').'}</p>`}
  <details class="bexp"><summary>What each stat means</summary>${ks.map(k=>`<p><b>${E(ADV[k][0])}</b>: ${E(ADV[k][1])}</p>`).join('')}<p class="bmut">Percentiles compare him with this season's regulars at his position (${E(A.qual||'')}). Computed by BFS from ${sp==='nfl'?'nflverse play-by-play totals':sp==='nhl'?'NHL box scores':'ESPN box scores'}${sp==='nba'||sp==='wnba'?'; BPM and VORP follow Basketball-Reference\'s BPM 2.0 method and match its published 2025-26 numbers to within about 0.2 points on average'+(sp==='wnba'?' (the NBA formula, applied to WNBA box scores)':''):''}.</p></details></section>`}
// MLB: ESPN carries Baseball-Reference's WAR and its own advanced line; BFS adds BABIP, K% and two BFS stats
function mlbAdv(j){if(!j||!j.categories)return '';const cat=n=>j.categories.find(c=>c.name===n),last=c=>{const s=c&&(c.statistics||[]);return s&&s.length?s[s.length-1]:null};
 const val=(c,lab)=>{const r=last(c);if(!r)return null;const i=(c.labels||[]).indexOf(lab);if(i<0)return null;const x=parseFloat(String(r.stats[i]).replace(/,/g,''));return isFinite(x)?x:null};
 const out=[];const add=(l,v,d,bfs)=>{if(v!=null&&isFinite(v))out.push([l,v,d,bfs])};
 const B_=cat('career-batting'),X=cat('expanded-batting'),A=cat('advanced-batting');let yr='';
 if(B_&&last(B_)){yr=(last(B_).season||{}).displayName||'';const g=l=>val(B_,l),x=l=>val(X,l),a=l=>val(A,l);
  const PA=x('PA'),AB=g('AB'),H=g('H'),HR=g('HR'),SO=g('SO')??g('K'),BB=g('BB'),HBP=g('HBP'),SF=x('SF'),TB=x('TB'),SB=g('SB'),CS=g('CS');
  add('WAR',a('WAR')??g('WAR'),'Wins Above Replacement (Baseball-Reference\'s, via ESPN): wins he added over a freely available replacement player. 2 is a solid starter, 5 an All-Star, 8+ an MVP season.');
  add('Offensive WAR',a('OWAR'),'The batting and baserunning part of WAR.');
  add('Isolated power',a('ISOP'),'Slugging % minus batting average: extra bases per at-bat. .200+ is real power.');
  add('Runs created per 27 outs',a('RC/27'),'Bill James\'s runs created, scaled to a full game of 27 outs: how many runs a lineup of nine of him would score.');
  if(PA&&SO!=null)add('Strikeout %',100*SO/PA,'Strikeouts ÷ plate appearances.');if(PA&&BB!=null)add('Walk %',100*BB/PA,'Walks ÷ plate appearances.');
  const bd=AB!=null&&SO!=null&&HR!=null?AB-SO-HR+(SF||0):null;if(bd>0&&H!=null)add('BABIP',(H-HR)/bd,'Batting average on balls in play: (H − HR) ÷ (AB − K − HR + SF). League average is near .290; far above or below usually drifts back.');
  if(PA&&TB!=null)add('BFS Bases per PA',(TB+(BB||0)+(HBP||0)+(SB||0)-(CS||0))/PA,'A BFS stat: every base he gets himself per plate appearance: total bases + walks + hit by pitch + steals − caught stealing, ÷ plate appearances.',1)}
 const P=j.categories.find(c=>/pitching/.test(c.name)&&!/post|expanded|advanced|opponent/.test(c.name));
 if(P&&last(P)&&!out.length){yr=(last(P).season||{}).displayName||'';const g=l=>val(P,l);const IP=g('IP'),K=g('K')??g('SO'),BB=g('BB'),HR=g('HR');
  const ipo=IP!=null?Math.floor(IP)+(Math.round((IP%1)*10))/3:null;   // 6.2 innings = 6 2/3
  const AP=j.categories.find(c=>/advanced-pitching/.test(c.name));if(AP)(AP.labels||[]).forEach((l,i)=>{if(/WAR/.test(l))add(l==='WAR'?'WAR':l,val(AP,l),'Wins Above Replacement (Baseball-Reference\'s, via ESPN).')});
  if(ipo>0){if(K!=null)add('K per 9',9*K/ipo,'Strikeouts per nine innings.');if(BB!=null)add('BB per 9',9*BB/ipo,'Walks per nine innings.');if(K!=null&&BB)add('K/BB',K/BB,'Strikeouts per walk.');if(HR!=null)add('HR per 9',9*HR/ipo,'Home runs allowed per nine innings.');
   if(K!=null&&BB!=null&&HR!=null)add('BFS Control Score',9*(K-BB-HR)/ipo,'A BFS stat: (strikeouts − walks − home runs) per nine innings. The three outcomes a pitcher controls most, in one number; 5+ is ace territory.',1)}}
 if(!out.length)return '';
 return `<section class="panel plx pfadv"><h3>Advanced <small class="bmut">${E(yr)}</small></h3><div class="bstat pfst">${out.map(([l,v,,b])=>`<div class="${b?'bfsst':''}"><small>${E(l)}${b?' <em class="bfstag">BFS</em>':''}</small><b>${Math.abs(v)<1&&!/WAR|9|K\/BB|Score/.test(l)?fmt(v,3).replace(/^0\./,'.'):/%/.test(l)?fmt(v,1)+'%':fmt(v,/WAR/.test(l)?1:2)}</b></div>`).join('')}</div>
  <details class="bexp"><summary>What each stat means</summary>${out.map(([l,,d])=>`<p><b>${E(l)}</b>: ${E(d)}</p>`).join('')}</details></section>`}
// soccer: per-appearance rates and finishing from ESPN's season line
function socAdv(S){if(!S||!S.splits||!S.splits.length)return '';const lab=S.labels||[],r=S.splits[0],v=k=>{const i=lab.indexOf(k);if(i<0)return null;const x=parseFloat(String(r.stats[i]).replace(/,/g,''));return isFinite(x)?x:null};
 const ap=v('APP')??v('GP')??v('STRT'),G=v('G'),A=v('A'),SH=v('SH'),ST=v('ST');const out=[];const add=(l,x,d,b,f)=>{if(x!=null&&isFinite(x))out.push([l,x,d,b,f])};
 if(ap)add('Goals + assists per appearance',((G||0)+(A||0))/ap,'Goal involvements per game he appeared in.',0,2);
 if(SH)add('Shot conversion',100*(G||0)/SH,'Goals ÷ shots. Around 10% is typical in Europe\'s top leagues.',0,1);
 if(SH&&ST!=null)add('Shots on target',100*ST/SH,'Share of his shots that were on target.',0,1);
 if(ap&&SH)add('Shots per appearance',SH/ap,'Shots per game he appeared in.',0,1);
 if(SH&&G!=null)add('BFS Finishing Edge',G-.1*SH,'A BFS stat: goals minus what a typical finisher scores on the same number of shots (1 in 10). Positive = he finishes better than his shot count says. It ignores shot quality, so penalty takers and poachers rate high.',1,1);
 if(!out.length)return '';return `<section class="panel plx pfadv"><h3>Advanced <small class="bmut">${E(r.displayName||'')}</small></h3><div class="bstat pfst">${out.map(([l,x,,b,n])=>`<div class="${b?'bfsst':''}"><small>${E(l)}${b?' <em class="bfstag">BFS</em>':''}</small><b>${/conversion|target/.test(l)?fmt(x,n)+'%':b?BFSC.sgn(x,n):fmt(x,n)}</b></div>`).join('')}</div>
  <details class="bexp"><summary>What each stat means</summary>${out.map(([l,,d])=>`<p><b>${E(l)}</b>: ${E(d)}</p>`).join('')}</details></section>`}

// ---------------------------------------------------------------- past seasons: every season of his career, from ESPN (all sports), plus BFS's advanced history
const CHARTK=['PTS','WAR','OPS','YDS','G','REC','SV%','ERA'];
async function pastSeasons(sp,id,q,A){const j=await J(API(sp,id,'/stats'+(q?'?'+q:'')));const H=A&&A.hist&&A.hist.rows&&A.hist.rows[String(id)];
 const cats=((j&&j.categories)||[]).filter(c=>(c.statistics||[]).length&&(c.labels||[]).length);if(!cats.length&&!H)return '';
 const TM=j&&j.teams?(Array.isArray(j.teams)?j.teams:Object.values(j.teams)):[];const tab=(s)=>{const t=TM.find(x=>x&&(x.slug===s.teamSlug||String(x.id)===String(s.teamId)));return t?(t.abbreviation||t.shortDisplayName||''):''};
 const gl={};((j&&j.glossary)||[]).forEach(g=>{if(g.abbreviation)gl[g.abbreviation]=g.displayName});
 const filt=((j&&j.filters)||[]).filter(f=>(f.options||[]).length>1);
 const fbar=filt.map(f=>`<span class="pfseg">${f.options.map(o=>`<button type="button" class="${String(o.value)===String(f.value)?'on':''}" data-pfq="${E(f.name+'='+o.value)}">${E(o.displayValue)}</button>`).join('')}</span>`).join('');
 const tabs=cats.map((c,i)=>`<button type="button" class="${i?'':'on'}" data-pft="${i}">${E(c.displayName||c.name)}</button>`).join('')+(H?`<button type="button" class="${cats.length?'':'on'}" data-pft="adv">BFS advanced</button>`:'');
 const panes=cats.map((c,i)=>{const rows=c.statistics.slice().reverse(),seen={};rows.forEach(r=>{const y=(r.season||{}).displayName;seen[y]=(seen[y]||0)+1});
  const ki=CHARTK.map(k=>c.labels.indexOf(k)).find(x=>x>=0);
  const ch=ki!=null&&rows.length>=2?BFSC.draw({type:'bars',title:`${c.labels[ki]} by season`,y:gl[c.labels[ki]]||c.labels[ki],bars:rows.slice().reverse().map(r=>{const y=(r.season||{}).displayName||'';const v=parseFloat(String(r.stats[ki]).replace(/,/g,''));return {x:seen[y]>1?`${y} ${tab(r)}`:y,v:isFinite(v)?v:0,hi:false,tip:`${y} ${tab(r)}: ${r.stats[ki]}`}})}):'';
  return `<div class="pfpane" data-pfp="${i}" ${i?'hidden':''}>${ch}<div class="btw"><table class="bxt"><thead><tr><th>Season</th><th>Team</th>${c.labels.map(l=>`<th title="${E(gl[l]||'')}">${E(l)}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr><td><b>${E((r.season||{}).displayName||'')}</b></td><td>${E(tab(r))}</td>${(r.stats||[]).map(v=>`<td>${E(v)}</td>`).join('')}</tr>`).join('')}${(c.totals||[]).length===c.labels.length?`<tr class="pftot"><td><b>Career</b></td><td></td>${c.totals.map(v=>`<td><b>${E(v)}</b></td>`).join('')}</tr>`:''}</tbody></table></div></div>`}).join('');
 const hp=H?`<div class="pfpane" data-pfp="adv" ${cats.length?'hidden':''}><div class="btw"><table class="bxt"><thead><tr>${A.hist.cols.map(c=>`<th>${E(c)}</th>`).join('')}</tr></thead><tbody>${H.slice().reverse().map(r=>`<tr>${r.map((v,i)=>`<td>${i?E(hfmt(A.hist.cols[i],v)):'<b>'+E(v)+'</b>'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
  <p class="bmut">BFS's advanced numbers for his past seasons (the last ${sp==='nfl'?'ten':'ten'} seasons BFS has box scores for; this season is in the Advanced section above). ${sp==='nba'||sp==='wnba'?'TS% is true shooting; BPM and VORP follow Basketball-Reference\'s BPM 2.0 method; BFS SVA is Shot Value Added for the season.':sp==='nfl'?'EPA/play: per dropback for QBs, per carry for RBs, per target for receivers. CPOE (completion % over expected) for QBs, target share for everyone else. BFS EPA-R: EPA Over Replacement. Havoc: BFS havoc plays (defenders).':'P/60: points per 60 minutes. SH% for skaters, SV% for goalies. BFS POR/82: Points Over Replacement per 82 games. GSAA: goals saved above average.'}</p></div>`:'';
 return `<section class="panel plx pfpast"><h3>Past seasons</h3>${fbar?`<div class="pffilt">${fbar}</div>`:''}<div class="pftabs" role="tablist">${tabs}</div>${panes}${hp}
  ${cats.length?`<details class="bexp"><summary>What the abbreviations mean</summary><p>${Object.entries(gl).map(([k,v])=>`<b>${E(k)}</b>: ${E(v)}`).join(' · ')}</p></details>`:''}<p class="bmut">Every season of his career${filt.some(f=>f.name==='league')?' (pick the league above for college years)':''}, newest first, from ESPN. A season with two rows is one where he changed teams. Seasons are named by the year they end in leagues that span two years.</p></section>`}
function wirePast(sp,id,A){const box=document.getElementById('pfpast');if(!box||box.dataset.w)return;box.dataset.w=1;
 box.addEventListener('click',async e=>{const t=e.target.closest('[data-pft]');if(t){box.querySelectorAll('[data-pft]').forEach(b=>b.classList.toggle('on',b===t));box.querySelectorAll('[data-pfp]').forEach(p=>p.hidden=p.dataset.pfp!==t.dataset.pft);return}
  const f=e.target.closest('[data-pfq]');if(f){const cur=new URLSearchParams(box.dataset.q||'');const [k,v]=f.dataset.pfq.split('=');cur.set(k,v);box.dataset.q=cur.toString();box.style.opacity=.5;const h=await pastSeasons(sp,id,box.dataset.q,A);box.style.opacity='';if(h)box.innerHTML=h;else f.closest('.pffilt').insertAdjacentHTML('beforeend','<small class="bmut"> No stats for that choice.</small>')}})}

// ---------------------------------------------------------------- the profile card
B.showProfile=async(sp,id)=>{if(!SP[sp]||!SP[sp].e){B.ov('<div class="panel">No profile for this player.</div>','team');return}
 B.ov('<div class="bload">Loading the player…</div>','team');
 const ADS=['nba','wnba','nfl','nhl'].includes(sp);
 const [a0,ov,D,L,fh,AD]=await Promise.all([J(API(sp,id)),J(API(sp,id,'/overview')),SP[sp].team?B.data(sp):null,B.data('leaders'),fantasyHref(sp,id),ADS?B.data('adv_'+sp):null]);
 const a=a0&&a0.athlete;if(!a){B.ov(`<div class="panel">ESPN did not return this player's page right now. <button class="ghost" type="button" onclick="BFS.showProfile('${E(sp)}','${E(id)}')">Try again</button></div>`,'team');return}
 const t=a.team||{},tk=teamKey(sp,t),T=D&&D.teams&&tk&&D.teams[tk],col=T&&T.c?'#'+T.c:t.color?'#'+t.color:'';
 const inj=(a.injuries||[])[0],st=a.status&&a.status.type!=='active'?a.status.name:'';
 const bio=[a.age?`Age ${a.age}`:'',a.displayHeight,a.displayWeight,a.displayBirthPlace?`Born ${a.displayBirthPlace}`:'',a.citizenship&&!a.displayBirthPlace?a.citizenship:'',a.college&&a.college.name?`College: ${a.college.name}`:'',a.displayDraft?`Draft: ${a.displayDraft}`:'',a.displayExperience,a.hand&&a.hand.displayValue&&sp==='nhl'?`Shoots ${a.hand.displayValue.toLowerCase()}`:''].filter(Boolean);
 // where BFS and ESPN rank the player
 const chips=[];const X=L&&L.sports&&L.sports[sp];const gs=sp==='nfl'?nflByEid(id):null;
 (X&&X.awards||[]).forEach(w=>(w.rows||[]).forEach((r,i)=>{if(String(r.id)===String(id)||(gs&&String(r.id)===gs))chips.push(`<a class="pfchip aw" href="#s/${sp}/leaders">No. ${i+1} in the ${E(w.n.replace(/ ladder$/,''))}${/ladder/.test(w.n)?' ladder':''}</a>`)}));
 (X&&X.cats||[]).forEach(c=>(c.rows||[]).forEach((r,i)=>{if(String(r.id)===String(id)&&chips.length<8&&!/^rating$/i.test(c.n||''))chips.push(`<a class="pfchip" href="#s/${sp}/leaders">${i+1}${['st','nd','rd'][i]||'th'} in ${E(SP[sp].s||SP[sp].n)} ${E(c.n)}</a>`)}));
 const ss=(a.statsSummary&&a.statsSummary.statistics)||[];
 const tiles=ss.map(s=>`<div><small>${E(s.displayName||s.name)}</small><b>${E(s.displayValue)}</b>${s.rankDisplayValue?`<small>${E(s.rankDisplayValue)} in the ${E(SP[sp].s||SP[sp].n)}</small>`:''}</div>`).join('');
 const S=ov&&ov.statistics,lab=(S&&S.labels)||[],dn=(S&&S.displayNames)||[];
 const splits=S&&(S.splits||[]).length?`<section class="panel plx"><h3>Season, recent and career</h3><div class="btw"><table class="bxt"><thead><tr><th></th>${lab.map((l,i)=>`<th title="${E(dn[i]||'')}">${E(l)}</th>`).join('')}</tr></thead><tbody>${S.splits.map(r=>`<tr><td><b>${E(r.displayName)}</b></td>${(r.stats||[]).map(v=>`<td>${E(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
  ${dn.length?`<details class="bexp"><summary>What the abbreviations mean</summary><p>${lab.map((l,i)=>dn[i]?`<b>${E(l)}</b>: ${E(dn[i])}`:'').filter(Boolean).join(' · ')}</p>${S.splits.some(r=>/projected/i.test(r.displayName))?'<p><b>Projected</b> is ESPN\'s full-season pace: what the player finishes with if the rest of the season goes like this one so far.</p>':''}</details>`:''}</section>`:'';
 const aw=(ov&&ov.awards||[]).filter(x=>x.name);const honors=aw.length?`<section class="panel plx"><h3>Honors</h3><div class="pfhon">${aw.slice(0,12).map(x=>`<span>${E(x.name)}<small>${E(x.displayCount||'')}${(x.seasons||[]).length?' · '+E(x.seasons.slice(0,4).join(', ')):''}</small></span>`).join('')}</div><p class="bmut">Seasons are named by the year they end (2026 = the 2025-26 season in leagues that span two years).</p></section>`:'';
 const rw=ov&&ov.rotowire&&ov.rotowire.headline?`<p class="pfnote"><b>Latest:</b> ${E(ov.rotowire.headline)} <small class="bmut">RotoWire via ESPN${ov.rotowire.published?` · ${E(ago(ov.rotowire.published))}`:''}</small></p>`:'';
 const news=(ov&&ov.news||[]).filter(n=>n.headline&&n.links&&n.links.web&&n.links.web.href).slice(0,4);
 const nh=rw||news.length?`<section class="panel plx"><h3>News</h3>${rw}${news.length?`<ul class="pfnews">${news.map(n=>`<li><a href="${E(n.links.web.href)}" target="_blank" rel="noopener">${E(n.headline)}</a> <small class="bmut">ESPN · ${E(ago(n.published))}</small></li>`).join('')}</ul>`:''}</section>`:'';
 const hs=(a.headshot&&a.headshot.href)||`https://a.espncdn.com/i/headshots/${SP[sp].hs||'nba'}/players/full/${encodeURIComponent(id)}.png`;
 const what=`${a.displayName}`;
 B.ov(`<div class="pfh" style="${col?`--tc:${E(col)}`:''}"><span class="bface pfface"><img src="${E(hs)}" alt="" onerror="this.remove()"><i>${E((a.displayName||'?').split(' ').map(x=>x[0]).slice(0,2).join(''))}</i></span>
  <div class="pfhm"><div class="bsp">${E(SP[sp].n)} · Player profile</div><h2>${E(a.displayName)}</h2><div class="bmut">${tk&&T?`<a href="#team/${sp}/${E(tk)}">${E(t.displayName||T.n)}</a>`:E(t.displayName||'')}${a.position?` · ${E(a.position.displayName||a.position.abbreviation)}`:''}${a.displayJersey?` · ${E(a.displayJersey)}`:''}${st?` · <b class="bxl">${E(st)}</b>`:''}${inj&&inj.status?` · <b class="bxl">${E(inj.status)}</b>`:''}</div>
  <div class="pfacts">${star('p',`${sp}:${id}`,what)}${fh?`<a class="btn" href="${fh}">Fantasy card →</a>`:''}</div></div></div>
  ${bio.length?`<p class="pfbio">${bio.map(E).join(' · ')}</p>`:''}${chips.length?`<div class="pfchips">${chips.join('')}</div>`:''}
  ${tiles?`<section class="panel plx"><h3>This season</h3><div class="bstat pfst">${tiles}</div>${ss.some(s=>s.rankDisplayValue)?`<p class="bmut">The small rank under each number is where the player stands in the whole league, from ESPN.</p>`:''}</section>`:''}
  ${T?`<section class="panel plx pfteam"><a href="#team/${sp}/${E(tk)}">${B.logo(T.logo,T.ab)}<span><b>${E(T.n)}</b><small>${E(T.rec||'')} · BFS Power ${BFSC.sgn(T.P)} (No. ${T.rk})</small></span></a><p class="bmut">BFS Power: how many ${E(D.unit||'points')} better or worse than an average team the ${E(T.s||T.n)} are on a neutral field.</p></section>`:''}
  ${ADS?advBlock(sp,AD,id):SP[sp].soc?socAdv(S):''}<div id="pfmlb"></div>${splits}<div id="pfpast"></div><div id="pfglog"></div>${honors}${nh}
  <p class="bmut">Profile, stats, game log and news: ESPN. Team ratings and award races: BFS.</p>`,'team');
 const [gl,ps]=await Promise.all([gameLog(sp,id,false),pastSeasons(sp,id,'',AD)]);const el=document.getElementById('pfglog');if(el&&gl)el.innerHTML=gl;
 const pe=document.getElementById('pfpast');if(pe&&ps){pe.outerHTML=`<div id="pfpast">${ps}</div>`;wirePast(sp,id,AD)}
 if(sp==='mlb'){const j=await J(API(sp,id,'/stats'));const m=mlbAdv(j);const me=document.getElementById('pfmlb');if(me&&m)me.innerHTML=m;
  if(!m){const jp=await J(API(sp,id,'/stats?category=pitching'));const m2=mlbAdv(jp);if(me&&m2)me.innerHTML=m2}}};

// ---------------------------------------------------------------- the fantasy card (NBA, NHL, MLB)
const T0=Date.UTC(2000,0,1)/864e5,nowT=()=>Date.now()/864e5-T0;
B.showPlayer=async(sport,id)=>{const [F,D]=await Promise.all([B.data(sport+'_fantasy'),B.data(sport)]);const p=F&&F.players.find(x=>String(x.id)===String(id));
 if(!p){B.ov(`<div class="panel">This player is not in BFS's ${E(SP[sport]?SP[sport].n:'')} fantasy pool. <a href="#p/${E(sport)}/${E(id)}">Open his profile →</a></div>`,'team');return}
 const T=(D&&D.teams)||{},tid=String(p.tid||''),tm=T[tid]||{},inS=F.mode==='in',M=F.model||{};
 // the week ahead: games in the next 7 days and the defenses faced (the same rule as Start / Sit)
 const t0=nowT(),R=((D&&D.rest)||[]).filter(([t,h,a,post])=>!post&&t>=t0-.2&&(h===tid||a===tid)).sort((x,y)=>x[0]-y[0]);
 const wk=R.filter(r=>r[0]<=t0+7).length,wkp=(p.fp||0)*wk;
 const defs=Object.values(T).map(t=>t.def).filter(v=>v!=null),dm=defs.reduce((a,b)=>a+b,0)/(defs.length||1),dsd=Math.sqrt(defs.reduce((a,b)=>a+(b-dm)**2,0)/(defs.length||1))||1;
 const road=R.slice(0,10).map(([t,h,a])=>{const home=h===tid,o=T[home?a:h]||{},q=o.def==null?0:(o.def-dm)/dsd,tag=q>=.75?'tough':q<=-.75?'soft':'avg';
  return `<a class="${tag}" href="#team/${sport}/${E(home?a:h)}"><small>${E(new Date((t+T0)*864e5).toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'}))}</small><b>${home?'vs':'@'} ${E(o.ab||'')}</b><em>${tag==='tough'?'Tough D':tag==='soft'?'Soft D':'Average D'}</em></a>`}).join('');
 const tr=p.fp_l15!=null&&p.fp_s!=null?p.fp_l15-p.fp_s:null,big=sport==='nba'?3:.5;
 const tile=(l,v,s,cls='')=>`<div class="${cls}"><small>${E(l)}</small><b>${v}</b>${s?`<small>${s}</small>`:''}</div>`;
 const tiles=[tile('BFS value',p.rk_p?`#${p.rk_p}`:'–',`in points leagues${p.rk_c?` · #${p.rk_c} in categories`:''}`),
  tile(inS?'Projection':'Projected',fmt(p.fp,1),inS?'fantasy points a game, rest of season':'fantasy points a game'),
  inS?tile('This week',wk?fmt(wkp,0):'–',`${wk} game${wk===1?'':'s'} in the next 7 days`):'',
  inS?tile('Season',fmt(p.fp_s,1),`${p.gp||0} games played`):'',
  inS&&p.fp_l15!=null?tile('Last 15 days',fmt(p.fp_l15,1),tr==null?'':tr>=big?'hot: above his season':tr<=-big?'cold: below his season':'in line with his season',tr==null?'':tr>=big?'up':tr<=-big?'down':''):'',
  inS&&p.fp_e!=null?tile('ESPN projection',fmt(p.fp_e,1),'per game'):'',
  p.ros!=null?tile('Rest of season',fmt(p.ros,0),'total points projected'):'',
  p.own!=null?tile('Rostered',Math.round(p.own)+'%','of ESPN leagues'):'',p.adp!=null?tile('ADP',fmt(p.adp,1),'average draft pick'):''].filter(Boolean).join('');
 // why the projection is what it is: BFS's tested blend, worked through with this player's numbers when they reproduce it exactly
 let why='';if(inS&&M.k!=null&&M.r!=null&&p.gp&&p.fp_s!=null){const n=p.gp,k=M.k,r=M.r,e=p.fp_e,l=p.fp_l15;
  const est=e!=null&&l!=null?(1-r)*(n*p.fp_s+k*e)/(n+k)+r*l:null;
  why=`<section class="panel plx"><h3>Why ${fmt(p.fp,1)} a game</h3><p>BFS blends three numbers, with weights found by testing on past seasons (${M.players_tested?`${M.players_tested.toLocaleString()} player-seasons`:'past seasons'}): this season's average, ESPN's projection, and the last 15 days.</p>
   ${est!=null&&Math.abs(est-p.fp)<.06?`<ol class="pfwhy"><li>Season (${fmt(p.fp_s,1)} over ${n} games) and ESPN's projection (${fmt(e,1)}) are mixed by games played: the season counts as ${n} games, ESPN's number as ${fmt(k,1)}. That gives <b>${fmt((n*p.fp_s+k*e)/(n+k),2)}</b>.</li>
   <li>The last 15 days (${fmt(l,1)}) get ${Math.round(r*100)}% of the final say, the mix above the other ${100-Math.round(r*100)}%: ${fmt(1-r,3)} × ${fmt((n*p.fp_s+k*e)/(n+k),2)} + ${fmt(r,3)} × ${fmt(l,1)} = <b>${fmt(est,2)}</b>.</li></ol>`:'<p>(For this player ESPN has no projection or the last 15 days are too few, so BFS uses last season or a cautious version of this season in its place.)</p>'}
   <p class="bmut">Why so little weight on the last 15 days? In the tests, hot and cold streaks mostly faded: ${M.rmse_test?`the blend missed by ${fmt(M.rmse_test.BFS,2)} points a game on average, against ${fmt(M.rmse_test['last 15 days'],2)} for the last 15 days alone and ${fmt(M.rmse_test['season so far'],2)} for the season alone.`:'recent form alone predicted worse than the blend.'}</p></section>`}
 // what stands out
 const N=[];if(tr!=null&&tr>=big)N.push(`Hot: ${fmt(p.fp_l15,1)} a game over the last 15 days, ${fmt(tr,1)} above his season. Expect some of that to fade.`);
 if(tr!=null&&tr<=-big)N.push(`Cold: ${fmt(p.fp_l15,1)} a game over the last 15 days, ${fmt(-tr,1)} below his season. Most cold spells end; check for an injury or a smaller role first.`);
 if(inS&&wk>=4)N.push(`${wk} games in the next 7 days: a volume week, good for weekly lineups.`);if(inS&&wk&&wk<=2)N.push(`Only ${wk} game${wk===1?'':'s'} in the next 7 days.`);
 if(p.own!=null&&p.own<50&&p.rk_p&&p.rk_p<=150)N.push(`Rostered in only ${Math.round(p.own)}% of ESPN leagues but No. ${p.rk_p} in BFS's points value: worth a look on waivers.`);
 if(p.adp!=null&&p.rk_p&&p.adp-p.rk_p>=25)N.push(`BFS values him well above where he was drafted (ADP ${Math.round(p.adp)}, BFS No. ${p.rk_p}).`);
 const zs=Object.entries(p.z||{}).filter(x=>x[1]!=null).sort((a,b)=>b[1]-a[1]);if(zs.length>2){N.push(`Category leagues: best in ${zs[0][0]} (${BFSC.sgn(zs[0][1],1)}), weakest in ${zs[zs.length-1][0]} (${BFSC.sgn(zs[zs.length-1][1],1)}).`)}
 if(p.inj)N.push(`Injury status: ${String(p.inj).replace(/_/g,' ').toLowerCase()}.`);
 const z=Object.entries(p.z||{}).filter(x=>x[1]!=null);
 const hs=`https://a.espncdn.com/i/headshots/${SP[sport].hs}/players/full/${E(p.id)}.png`;
 B.ov(`<div class="fch" style="--c1:#${E(tm.c||'334155')};--c2:#${E(tm.c2||'64748b')}"><span class="fchimg"><img src="${hs}" alt="" onerror="this.remove()"></span><div class="fchm"><div class="bsp">${E(SP[sport].n)} · Fantasy card</div><h2>${E(p.n)}</h2>
  <div>${p.tid?`<a href="#team/${sport}/${E(p.tid)}">${E(p.tm||'')}</a>`:E(p.tm||'')} · ${E((p.el&&p.el.length?p.el:[p.pos]).join(', '))}${p.inj?` · <b class="bxl">${E(String(p.inj).replace(/_/g,' ').toLowerCase())}</b>`:''}</div>
  <div class="pfacts">${star('p',`${sport}:${p.id}`,p.n)}<a class="btn" href="#p/${sport}/${E(p.id)}">Player profile →</a></div></div><div class="fchn"><b>${fmt(p.fp,1)}</b><small>BFS ${inS?'fantasy points a game':'projected points a game'}</small></div></div>
  <div class="bstat fctiles">${tiles}</div>${why}
  ${N.length?`<section class="panel plx"><h3>What stands out</h3><ul class="key">${N.map(x=>`<li>${E(x)}</li>`).join('')}</ul></section>`:''}
  ${road?`<section class="panel plx"><h3>Road ahead</h3><div class="plsch">${road}</div><p class="bmut">Each game is graded by the opponent's BFS defensive rating: tough or soft means at least 0.75 standard deviations better or worse than an average ${E(SP[sport].n)} defense, so expect a little less or a little more from him.</p></section>`:''}
  <div id="plglog"></div>
  ${z.length?`<section class="panel plx"><h3>Category value</h3>${BFSC.draw({type:'cbar',title:'Z-score in each category vs the average rostered player',rows:z.map(([k,v])=>({k,v})),d:1})}
   ${learn('How to read this chart',['Each bar is one stat category. A z-score counts how many standard deviations (the typical spread between players) he sits above or below the average rostered player: +1.0 is clearly better than average, −1.0 clearly worse, 0 exactly average.','Bars to the right help your team win that category; bars to the left hurt it. Percentages (FG%, FT%, SV%, AVG) are weighted by volume, so a great shooter on few shots counts for less.'])}</section>`:''}
  <p class="bmut">Points: ESPN's default ${E(SP[sport].n)} scoring. Stats: ESPN. <a href="#s/${sport}/fantasy">All ${E(SP[sport].n)} fantasy rankings →</a></p>`,'team');
 const gl=await gameLog(sport,p.id,true);const el=document.getElementById('plglog');if(el&&gl)el.innerHTML=gl};

// ---------------------------------------------------------------- routes and the NFL card's link to the profile
(()=>{const r0=B.route;B.route=h=>{const [k,a,b]=String(h||'').split('/');if(k==='p'&&SP[a]&&b){if(!['hub','community'].includes(document.body.dataset.tab))B.openHub(a,'news');try{history.replaceState(null,'','#'+h)}catch(e){}B.showProfile(a,b);return true}return r0(h)}})();
// the NFL fantasy card gets a "Player profile" link (its players carry their ESPN id)
new MutationObserver(()=>{const c=document.getElementById('pcard');if(!c||c.querySelector('.pfnfl'))return;const h=(location.hash.match(/^#players\/([^/]+)/)||[])[1];const p=h&&typeof PI!=='undefined'&&PI[h];
 if(p&&p.eid){const ph=c.querySelector('.phero');if(ph)ph.insertAdjacentHTML('afterend',`<p class="pfnfl"><a class="btn" href="#p/nfl/${E(p.eid)}">Player profile →</a> <span class="bmut">career, season splits, honors and news</span></p>`)}}).observe(document.body,{childList:true,subtree:true});
})();
