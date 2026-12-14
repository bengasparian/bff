/* BFS Community as a social app: one bar with For you, Following, Explore, Notifications, Messages and Profile.
   - For you / Following: the feeds, with sport chips under them.
   - Explore: what is trending, the most liked posts of the week, photos, people to follow, the sports.
   - Notifications: likes, replies, quotes, reposts, new followers and @mentions, worked out from the posts themselves
     (nothing new is stored), with an unread count.
   - Messages: the inbox and the chat, inside the page.
   - Profile: a grid of posts (Instagram style), replies, saved posts, followers and following lists.
   Saved posts and muted people live in this browser only (nobody else sees them). Loaded after bfs_social.js. */
(()=>{
const lsJ=(k,d)=>{try{const v=JSON.parse(localStorage.getItem(k));return v==null?d:v}catch(e){return d}},lsW=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
SOC.saved=new Set(lsJ('bfs_saved',[]));SOC.muted=new Set(lsJ('bfs_muted',[]));
const IC={all:'<path d="M4 11l8-6 8 6v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>',following:'<circle cx="9" cy="8" r="3.2"/><path d="M3 19c.8-3.3 3.2-5 6-5s5.2 1.7 6 5M16 5.5a3 3 0 0 1 0 5.6M18 14c1.6.7 2.6 2.4 3 5"/>',
 explore:'<circle cx="12" cy="12" r="8.5"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',notifs:'<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20a2 2 0 0 0 4 0"/>',
 dm:'<path d="M4 5h16v11H9l-5 4z"/>',me:'<circle cx="12" cy="8.5" r="3.6"/><path d="M4.5 20c1-4 4-6 7.5-6s6.5 2 7.5 6"/>'};
const NAV=[['all','For you'],['following','Following'],['explore','Explore'],['notifs','Alerts'],['dm','Messages'],['me','Profile']];
const FEEDS=k=>k==='all'||k==='following'||String(k).startsWith('sport:');
const svg=k=>`<svg viewBox="0 0 24 24" aria-hidden="true">${IC[k]}</svg>`;
// ---- the bar
window.feedTabs=function(){const k=CM.kind||'all',v2=SOC.v2&&me();
 const top=NAV.filter(([v])=>v==='all'||v==='explore'||v2).map(([v,n])=>{const on=v===k||(v==='all'&&String(k).startsWith('sport:'));
  return `<button type="button" role="tab" data-p="${v}" class="cmtb${on?' on':''}" aria-selected="${on}">${svg(v)}<span>${n}</span>${v==='notifs'&&NTF.unread?`<em class="cmbadge">${NTF.unread>99?'99+':NTF.unread}</em>`:''}</button>`}).join('');
 const chips=FEEDS(k)&&k!=='following'?`<div class="cmchips">${[['all','All sports'],...Object.entries(SPN).filter(([s])=>s).map(([s,n])=>['sport:'+s,SPS2[s]||n])].map(([v,n])=>`<button type="button" data-p="${v}" class="${k===v?'on':''}">${esc(n)}</button>`).join('')}</div>`:'';
 return `<div class="cmtop">${top}</div>${chips}`};
// ---- muted people never show in your feeds; saved posts are kept for you
const cp0=window.cmPost;window.cmPost=function(x,opt={}){if(x&&SOC.muted.has(x.uid)&&x.uid!==me()&&!opt.inThread)return '';let h=cp0(x,opt);if(!h||!x||x.kind==='repost'||!h.includes('class="cmbar"'))return h;
 const svd=SOC.saved.has(x._id);return h.replace(/<\/div><\/article>$/,`<button type="button" class="cmbtn cmsave${svd?' on':''}" data-save="${esc(x._id)}" title="${svd?'Unsave':'Save'}" aria-pressed="${svd}">${svd?'★':'☆'}</button><button type="button" class="cmbtn cmmore" data-pmenu="${esc(x._id)}" data-puid="${esc(x.uid||'')}" data-puser="${esc(x.username||'')}" title="More" aria-label="More options">⋯</button></div></article>`)};
// ---- views
const VIEWS={explore,notifs,dm:dmView,me:()=>meView()};
const rc0=window.renderCommunity;
window.renderCommunity=function(){const k=CM.kind||'all';
 if(FEEDS(k)||!VIEWS[k]){rc0();const nw=g('cm_new');if(nw)nw.hidden=false;return}
 const kb=g('cm_kind');if(kb)kb.innerHTML=feedTabs();const nw=g('cm_new');if(nw){nw.innerHTML='';nw.hidden=true}const mb=g('cm_more');if(mb)mb.hidden=true;
 const el=g('cm_feed');if(!el)return;if(!MEMBERS()){el.innerHTML='<p class="m">The Community tab works on BFS\'s own site.</p>';return}
 el.innerHTML='<div class="bload">Loading…</div>';const want=k;
 Promise.resolve(VIEWS[k](el)).catch(e=>{if(CM.kind===want)el.innerHTML=`<div class="cmempty">${fsErr(e)}</div>`});
 const mc=g('cm_me');if(mc)meCard().then(h=>{mc.innerHTML=h});const sd=g('cm_trend');if(sd&&SOC.v2&&!sd.innerHTML)sideHtml().then(h=>{sd.innerHTML=h})};
const paint=(el,k,h)=>{if(CM.kind===k&&el.isConnected)el.innerHTML=h};
// Explore: trending, top posts of the week, photos, people, sports
async function explore(el){await socCheck();const rec=await socRecent();const L=rec.filter(p=>p.kind!=='repost'&&!p.reply&&!(SOC.muted.has(p.uid)&&p.uid!==me()));
 const wk=Date.now()-7*864e5,top=L.filter(p=>new Date(p.created)>wk).sort((a,b)=>((b.likes||0)*2+(b.replies||0)*3+(b.reposts||0)*3)-((a.likes||0)*2+(a.replies||0)*3+(a.reposts||0)*3)).slice(0,6);
 const tr=await trending(''),pics=L.filter(p=>p.pic&&p.picOk).slice(0,9);
 const who={};rec.forEach(p=>{if(p.uid!==me()&&p.username&&!who[p.uid])who[p.uid]={...p,n:0};if(who[p.uid])who[p.uid].n++});
 const ppl=Object.values(who).filter(p=>!(SOC.following||new Set()).has(p.uid)).sort((a,b)=>b.n-a.n).slice(0,8);
 const bySp={};L.forEach(p=>{if(p.sport)bySp[p.sport]=(bySp[p.sport]||0)+1});
 await Promise.all([myLikes(top),quotes(top)]);
 paint(el,'explore',`<div class="cmexp">
  <section><h2 class="cmh2">Trending now</h2>${tr.length?`<div class="cmtrend">${tr.map(([t,n],i)=>`<a href="#tag/${esc(t)}"><small>${i+1} · trending</small><b>#${esc(t)}</b><small>${n} post${n>1?'s':''} in 3 days</small></a>`).join('')}</div>`:'<p class="m">No hashtags yet. Add a #hashtag to a post and it can trend here.</p>'}</section>
  <section><h2 class="cmh2">Sports</h2><div class="cmspg">${Object.entries(SPN).filter(([s])=>s).map(([s,n])=>`<button type="button" data-p="sport:${s}"><span>${esc(n)}</span><small>${bySp[s]||0} recent post${bySp[s]===1?'':'s'}</small></button>`).join('')}</div></section>
  ${ppl.length?`<section><h2 class="cmh2">People to follow</h2><div class="cmppl">${ppl.map(p=>`<div class="cmpc"><a href="#u/${esc(p.username)}">${uAv(p,56)}<b>${esc(p.username)}</b><small class="sub">${p.n} recent post${p.n>1?'s':''}</small></a>${me()&&SOC.v2?`<button type="button" class="btn" data-follow="${esc(p.uid)}">Follow</button>`:''}</div>`).join('')}</div></section>`:''}
  ${pics.length?`<section><h2 class="cmh2">Photos</h2>${grid(pics)}</section>`:''}
  <section><h2 class="cmh2">Top posts this week</h2>${top.length?top.map(x=>cmPost(x)).join(''):'<p class="m">Nothing yet this week. Post something!</p>'}</section></div>`)}
// a grid of posts: the picture if it has an approved one, otherwise the words on a card in the sport's color
const SPC={nfl:'#22c55e',nba:'#f97316',nhl:'#38bdf8',mlb:'#ef4444',soccer:'#a3e635',wnba:'#fb923c',ncaaf:'#eab308',ncaam:'#6366f1',mma:'#e11d48',boxing:'#f43f5e'};
function grid(L){return `<div class="cmgrid">${L.map(p=>{const pic=p.pic&&(p.picOk||p.uid===me());return `<a class="cmgt${pic?' pic':''}" href="#post/${esc(p.root||p._id)}" style="--sc:${SPC[p.sport]||'var(--acc)'}">${pic?`<img src="${esc(p.pic)}" alt="" loading="lazy">`:`<span>${esc(String(p.text||'').slice(0,120))}</span>`}<i>♥ ${p.likes||0} · 💬 ${p.replies||0}</i>${p.sport?`<em>${esc(SPN[p.sport]||p.sport)}</em>`:''}</a>`}).join('')}</div>`}
// Notifications: worked out from posts, likes and follows that point at you
const NTF={at:0,list:null,unread:0};const SEEN='bfs_ntf_seen';
const pname=new Map();async function prof(uid){if(!pname.has(uid))pname.set(uid,sget('profiles/'+uid).catch(()=>null));return await pname.get(uid)}
const chunk=(a,n)=>{const o=[];for(let i=0;i<a.length;i+=n)o.push(a.slice(i,i+n));return o};
async function loadNtf(force){const u=me();if(!u||!SOC.v2||!PROF.me)return [];if(NTF.list&&!force&&Date.now()-NTF.at<60000)return NTF.list;
 const mine=(await posts(eq('uid',u),100)).filter(p=>p.kind!=='repost');const ids=mine.map(p=>p._id),byId=Object.fromEntries(mine.map(p=>[p._id,p]));const out=[];
 const q=async(f)=>(await Promise.all(chunk(ids,30).map(c=>sq({from:[{collectionId:'posts'}],where:{fieldFilter:{field:{fieldPath:f},op:'IN',value:sv(c)}},limit:200})))).flat();
 const [rep,quo,fol,rec]=await Promise.all([ids.length?q('reply'):[],ids.length?q('quote'):[],sq({from:[{collectionId:'follows'}],where:eq('target',u),limit:300}),socRecent()]);
 rep.filter(p=>p.uid!==u).forEach(p=>out.push({t:p.created,k:'reply',who:p,post:p,on:byId[p.reply]}));
 quo.filter(p=>p.uid!==u).forEach(p=>out.push({t:p.created,k:p.kind==='repost'?'repost':'quote',who:p,post:p,on:byId[p.quote]}));
 fol.forEach(f=>out.push({t:f.created,k:'follow',uid:f.uid}));
 const at=new RegExp('(^|[^\\w])@'+String(PROF.me.username).replace(/[^A-Za-z0-9_]/g,'')+'\\b','i');
 rec.filter(p=>p.uid!==u&&at.test(p.text||'')&&!rep.some(r=>r._id===p._id)).forEach(p=>out.push({t:p.created,k:'mention',who:p,post:p}));
 const liked=mine.filter(p=>(p.likes||0)>0).slice(0,15);
 const L=await Promise.all(liked.map(p=>sq({from:[{collectionId:'likes'}],limit:50},'posts/'+p._id).then(r=>r.map(x=>({t:x.created,k:'like',uid:x._id,on:p}))).catch(()=>[])));
 L.flat().filter(x=>x.uid!==u).forEach(x=>out.push(x));
 await Promise.all([...new Set(out.filter(x=>x.uid).map(x=>x.uid))].map(prof));
 out.forEach(x=>{if(x.uid&&!x.who){const p=pname.get(x.uid);x.whoP=p}});
 NTF.list=out.filter(x=>x.t).sort((a,b)=>String(b.t).localeCompare(String(a.t))).slice(0,150);NTF.at=Date.now();
 const seen=lsJ(SEEN,'');NTF.unread=NTF.list.filter(x=>String(x.t)>seen).length;return NTF.list}
const NTXT={reply:'replied to your post',quote:'quoted your post',repost:'reposted your post',follow:'started following you',mention:'mentioned you',like:'liked your post'};
const NIC={reply:'💬',quote:'✎',repost:'🔁',follow:'👤',mention:'@',like:'♥'};
async function notifs(el){if(!me()){paint(el,'notifs','<div class="cmempty"><b>Sign in to see your notifications.</b></div>');return}
 await socCheck();const L=await loadNtf(true);const seen=lsJ(SEEN,'');const ws=await Promise.all(L.map(x=>x.uid?prof(x.uid):x.who));
 const F=CM.nf||'all';const fl=[['all','All'],['like','Likes'],['reply','Replies'],['follow','Follows'],['mention','Mentions']];
 const rows=L.map((x,i)=>({...x,w:ws[i]||{username:'member'}})).filter(x=>F==='all'||x.k===F||(F==='reply'&&(x.k==='quote'||x.k==='repost')));
 const day=t=>{const d=(Date.now()-new Date(t))/864e5;return d<1?'Today':d<7?'This week':'Earlier'};let last='';
 paint(el,'notifs',`<div class="cmnf"><div class="cmchips">${fl.map(([v,n])=>`<button type="button" data-nf="${v}" class="${F===v?'on':''}">${n}</button>`).join('')}</div>
  ${rows.length?rows.map(x=>{const hd=day(x.t)!==last?`<h3 class="cmday">${last=day(x.t)}</h3>`:'';const name=x.w.username||'member',href=x.post?`#post/${esc(x.post.root||x.post._id)}`:x.on?`#post/${esc(x.on.root||x.on._id)}`:`#u/${esc(name)}`;
   return `${hd}<a class="cmni${String(x.t)>seen?' new':''}" href="${href}"><span class="cmnic k-${x.k}">${NIC[x.k]}</span>${uAv(Object.assign({uid:x.uid||x.w.uid},x.w),36)}<span class="cmnt"><span><b>${esc(name)}</b> ${NTXT[x.k]}${x.post&&x.post.text?`: <q>${esc(String(x.post.text).slice(0,90))}</q>`:x.on&&x.on.text?` <q>${esc(String(x.on.text).slice(0,70))}</q>`:''}</span><small class="sub">${agoTxt(x.t)}</small></span>${x.k==='follow'&&!(SOC.following||new Set()).has(x.uid)?`<button type="button" class="btn" data-follow="${esc(x.uid)}">Follow back</button>`:''}</a>`}).join(''):'<div class="cmempty"><b>Nothing here yet.</b><p class="m">When people like, reply to, quote or repost your posts, follow you or mention you with @'+esc(PROF.me?PROF.me.username:'you')+', it shows up here.</p></div>'}</div>`);
 if(L.length)lsW(SEEN,String(L[0].t));NTF.unread=0;const kb=g('cm_kind');if(kb&&CM.kind==='notifs')kb.innerHTML=feedTabs()}
// Messages, inside the page: the inbox on the left, the chat on the right (one column on phones)
let DMT=null;
async function dmView(el,cid){const u=me();if(!u){paint(el,'dm','<div class="cmempty"><b>Sign in to send and read messages.</b></div>');return}await socCheck();clearInterval(DMT);
 const C=(await sq({from:[{collectionId:'dms'}],where:{fieldFilter:{field:{fieldPath:'members'},op:'ARRAY_CONTAINS',value:{stringValue:u}}},limit:100},'',true)).sort((a,b)=>String(b.at).localeCompare(String(a.at)));
 await Promise.all(C.flatMap(c=>c.members).filter(x=>x!==u).map(prof));cid=cid||SOC.dmCid||'';
 let body='';if(cid&&C.some(c=>c._id===cid)){const M=await sq({from:[{collectionId:'msgs'}],orderBy:[{field:{fieldPath:'created'},direction:'ASCENDING'}],limit:300},'dms/'+cid,true);
  const oid=cid.split('_').find(x=>x!==u),op=(await prof(oid))||{username:'member'};
  body=`<div class="dmhead"><button type="button" class="ghost dmback" data-dmc="">←</button><a href="#u/${esc(op.username)}">${uAv(Object.assign({uid:oid},op),32)} <b>${esc(op.username)}</b></a></div><div class="dmlist" id="dm_list">${M.map(m=>`<div class="dm ${m.uid===u?'me':''}"><span>${rich(m.text)}</span><small class="sub">${m.created?agoTxt(m.created):''}</small></div>`).join('')||'<p class="m">Say hi.</p>'}</div>
  <form class="dmform" id="dm_form" data-cid="${esc(cid)}" data-other="${esc(oid)}" data-inline="1"><input name="text" maxlength="1000" autocomplete="off" placeholder="Message ${esc(op.username)}" required><button class="btn" type="submit">Send</button></form>`}
 paint(el,'dm',`<div class="dmgrid cmdm${cid?' open':''}"><div class="dmconv">${C.map(c=>{const oid=c.members.find(x=>x!==u),op=pname.get(oid);return `<button type="button" class="${c._id===cid?'on':''}" data-dmc="${esc(c._id)}">${uAv(Object.assign({uid:oid},op||{}),40)}<span><b>${esc((op&&op.username)||'member')}</b><small class="sub">${c.by===u?'You: ':''}${esc((c.last||'').slice(0,40))} · ${c.at?agoTxt(c.at):''}</small></span></button>`}).join('')||'<p class="m">No conversations yet. Open someone\'s profile and press Message (you can message people who follow you).</p>'}</div><div class="dmmain">${body||'<div class="cmempty"><b>Your messages</b><p class="m">Pick a conversation, or start one from a profile.</p></div>'}</div></div>`);
 const l=g('dm_list');if(l)l.scrollTop=l.scrollHeight;
 if(cid)DMT=setInterval(()=>{if(CM.kind!=='dm'||!g('dm_list')||document.body.dataset.tab!=='community'){clearInterval(DMT);return}if(document.activeElement&&document.activeElement.closest&&document.activeElement.closest('#dm_form')&&document.activeElement.value)return;dmView(el,cid)},15000)}
// Profile: header, counts, the grid, replies, saved
async function meView(){if(!me()||!PROF.me){paint(g('cm_feed'),'me','<div class="cmempty"><b>Sign in and pick a username to have a profile.</b></div>');return}const h=await profileHtml(me(),PROF.me.username,true);paint(g('cm_feed'),'me',h)}
async function profileHtml(uid,name,inline){await socCheck();const [pr,L,fl,fg]=await Promise.all([sget('profiles/'+uid),posts(eq('uid',uid),150),SOC.v2?sq({from:[{collectionId:'follows'}],where:eq('target',uid),limit:1000}):[],SOC.v2?sq({from:[{collectionId:'follows'}],where:eq('uid',uid),limit:1000}):[]]);
 byNew(L);await Promise.all([myLikes(L),quotes(L),myFollows()]);const mine=uid===me(),fol=(SOC.following||new Set()).has(uid),followsMe=fg.some(f=>f.target===me());
 const P=L.filter(x=>x.kind!=='repost'&&!x.reply),R=L.filter(x=>x.reply),RP=L.filter(x=>x.kind==='repost');
 const sp={};P.forEach(p=>{if(p.sport)sp[p.sport]=(sp[p.sport]||0)+1});const tops=Object.entries(sp).sort((a,b)=>b[1]-a[1]).slice(0,3);
 const likes=L.reduce((a,p)=>a+(p.likes||0),0);const tab=SOC.ptab&&SOC.ptab.uid===uid?SOC.ptab.t:'posts';
 const nm=(pr&&pr.username)||name;SOC.pctx={uid,name:nm,inline};
 return `<div class="cmprof"><div class="cmph">${uAv(Object.assign({uid},pr||{}),86,mine)}<div class="cmphm"><h2>${esc(nm)}</h2><small class="sub">@${esc(String(nm).toLowerCase())}${followsMe&&!mine?' · <b>follows you</b>':''}${pr&&pr.created?` · joined ${esc(new Date(pr.created).toLocaleDateString(undefined,{month:'short',year:'numeric'}))}`:''}</small>
  <div class="cmpcnt"><span><b>${P.length}</b> posts</span><button type="button" data-plist="followers" data-puid="${esc(uid)}"><b>${fl.length}</b> followers</button><button type="button" data-plist="following" data-puid="${esc(uid)}"><b>${fg.length}</b> following</button><span><b>${likes}</b> likes</span></div>
  ${tops.length?`<div class="cmpsp">${tops.map(([s,n])=>`<span style="--sc:${SPC[s]||'var(--acc)'}">${esc(SPN[s]||s)} · ${n}</span>`).join('')}</div>`:''}
  <div class="cmpact">${mine?`<button type="button" class="ghost" data-openacc="main">Edit profile & picture</button><a class="ghost" href="#s/play/shop">Frames & flair</a>`:me()&&SOC.v2?`<button type="button" class="btn" data-follow="${esc(uid)}">${fol?'Following':'Follow'}</button>${followsMe?` <button type="button" class="ghost" data-dmto="${esc(uid)}" data-dmname="${esc(nm)}">Message</button>`:''} <button type="button" class="ghost" data-mute="${esc(uid)}">${SOC.muted.has(uid)?'Unmute':'Mute'}</button>`:''}</div></div></div>
  ${window.BFSPLAY&&BFSPLAY.live()?await BFSPLAY.trophyHtml(uid,mine).catch(()=>''):''}
  <div class="cmptabs" data-puid="${esc(uid)}">${[['posts','▦ Posts'],['replies','↩ Replies'],['reposts','🔁 Reposts'],...(mine?[['saved','☆ Saved']]:[])].map(([v,n])=>`<button type="button" data-ptab="${v}" class="${tab===v?'on':''}">${n}</button>`).join('')}</div>
  <div class="cmpbody">${tab==='posts'?(P.length?grid(P):'<p class="m cmempty">No posts yet.</p>'):tab==='replies'?(R.map(x=>cmPost(x)).join('')||'<p class="m cmempty">No replies yet.</p>'):tab==='reposts'?(RP.map(x=>cmPost(x)).join('')||'<p class="m cmempty">No reposts yet.</p>'):await savedHtml()}</div></div>`}
async function savedHtml(){const ids=[...SOC.saved].slice(-60).reverse();if(!ids.length)return '<div class="cmempty"><b>Nothing saved yet.</b><p class="m">Press ☆ on any post to keep it here. Saved posts are private: they live in this browser only.</p></div>';
 const L=(await Promise.all(ids.map(id=>sget('posts/'+id).catch(()=>null)))).filter(Boolean);await Promise.all([myLikes(L),quotes(L)]);return L.map(x=>cmPost(x)).join('')||'<p class="m">Those posts were deleted.</p>'}
window.openProfile=async function(name){BFS.ov('<div class="bload">Loading…</div>','team');try{await socCheck();const un=await sget('usernames/'+String(name).toLowerCase());if(!un){BFS.ov('<div class="panel">No member with that username.</div>','team');return}
 BFS.ov(await profileHtml(un.uid,name,false),'team')}catch(e){BFS.ov(`<div class="panel">${fsErr(e)}</div>`,'team')}};
async function peopleList(kind,uid){BFS.ov('<div class="bload">Loading…</div>','team');try{const F=await sq({from:[{collectionId:'follows'}],where:eq(kind==='followers'?'target':'uid',uid),limit:300});await myFollows();
 const ids=F.map(f=>kind==='followers'?f.uid:f.target);const P=await Promise.all(ids.map(prof));
 BFS.ov(`<h2>${kind==='followers'?'Followers':'Following'}</h2>${P.map((p,i)=>p?`<div class="cmwho"><a href="#u/${esc(p.username)}">${uAv(Object.assign({uid:ids[i]},p),40)}<span><b>${esc(p.username)}</b><small class="sub">@${esc(String(p.username).toLowerCase())}</small></span></a>${me()&&ids[i]!==me()&&SOC.v2?`<button type="button" class="ghost" data-follow="${esc(ids[i])}">${SOC.following.has(ids[i])?'Following':'Follow'}</button>`:''}</div>`:'').join('')||'<p class="m">Nobody yet.</p>'}`,'team')}catch(e){BFS.ov(`<div class="panel">${fsErr(e)}</div>`,'team')}}
// ---- clicks
document.addEventListener('click',async e=>{const t=e.target;
 const s=t.closest('[data-save]');if(s){e.preventDefault();const id=s.dataset.save,on=SOC.saved.has(id);on?SOC.saved.delete(id):SOC.saved.add(id);lsW('bfs_saved',[...SOC.saved]);s.classList.toggle('on',!on);s.textContent=on?'☆':'★';s.setAttribute('aria-pressed',String(!on));toast(on?'Removed from Saved':'Saved to your profile (only you can see it)','ok');return}
 const m=t.closest('[data-pmenu]');if(m){e.preventDefault();const id=m.dataset.pmenu,uid=m.dataset.puid,un=m.dataset.puser,own=uid===me();
  const ch=await new Promise(res=>{const b=document.createElement('div');b.className='cmmenu';b.innerHTML=`<button type="button" data-v="link">🔗 Copy link</button><button type="button" data-v="prof">👤 View @${esc(un)}</button>${!own&&me()?`<button type="button" data-v="mute">🔇 ${SOC.muted.has(uid)?'Unmute':'Mute'} @${esc(un)}</button><button type="button" data-v="rep">⚑ Report post</button>`:''}${own||isAdmin()?'<button type="button" data-v="del">🗑 Delete post</button>':''}<button type="button" data-v="x">Cancel</button>`;document.body.appendChild(b);b.onclick=ev=>{const v=ev.target.closest('[data-v]');if(!v)return;b.remove();res(v.dataset.v)}});
  if(ch==='link'){const u=location.origin+location.pathname+'#post/'+id;(navigator.clipboard?navigator.clipboard.writeText(u):Promise.reject()).then(()=>toast('Link copied','ok')).catch(()=>prompt('Copy this link',u))}
  else if(ch==='prof')location.hash='u/'+un;else if(ch==='mute')muteToggle(uid,un);
  else if(ch==='rep'||ch==='del'){const b=document.querySelector(`[data-${ch==='rep'?'cmrep':'cmdel'}="${CSS.escape(id)}"]`);if(b)b.click()}return}
 const mu=t.closest('[data-mute]');if(mu){muteToggle(mu.dataset.mute,'');mu.textContent=SOC.muted.has(mu.dataset.mute)?'Unmute':'Mute';return}
 const pl=t.closest('[data-plist]');if(pl){peopleList(pl.dataset.plist,pl.dataset.puid);return}
 const pt=t.closest('[data-ptab]');if(pt){const box=pt.closest('.cmprof'),c=SOC.pctx;if(!c)return;SOC.ptab={uid:c.uid,t:pt.dataset.ptab};box.style.opacity=.6;const h=await profileHtml(c.uid,c.name,c.inline);box.outerHTML=h;return}
 const nf=t.closest('[data-nf]');if(nf){CM.nf=nf.dataset.nf;notifs(g('cm_feed'));return}
 const dc=t.closest('[data-dmc]');if(dc&&t.closest('#cm_feed')){SOC.dmCid=dc.dataset.dmc;dmView(g('cm_feed'),dc.dataset.dmc);return}
 const sp=t.closest('.cmspg [data-p]');if(sp){CM.kind=sp.dataset.p;renderCommunity();return}});
function muteToggle(uid,un){const on=SOC.muted.has(uid);on?SOC.muted.delete(uid):SOC.muted.add(uid);lsW('bfs_muted',[...SOC.muted]);toast(on?'Unmuted':`Muted${un?' @'+esc(un):''}: their posts stay out of your feeds (only on this device)`,'ok');if(document.body.dataset.tab==='community'&&FEEDS(CM.kind||'all'))renderCommunity()}
// sending from the in-page chat stays in the page
const ds0=window.dmSend;window.dmSend=async function(f){if(!f.dataset.inline)return ds0(f);const u=me(),cid=f.dataset.cid,text=f.text.value.trim();if(!text)return;const c=modCheck(text);if(!c.ok){toast(c.why,'warn');return}
 const mid=Date.now().toString(36)+Math.random().toString(36).slice(2,6);f.querySelector('button').disabled=true;
 try{await fsCommit([W2('dms/'+cid,{last:text.slice(0,200),by:u},{mask:['last','by'],now:['at']}),W2(`dms/${cid}/msgs/${mid}`,{uid:u,text},{create:true,now:['created']})]);dmView(g('cm_feed'),cid)}
 catch(e2){f.querySelector('button').disabled=false;toast(/PERMISSION/.test(String(e2.message))?'That message was turned down: keep to the community rules, and wait a second between messages.':fsErr(e2),'warn')}};
// #dm with no conversation opens Messages in the page; the header button too
(()=>{const r0=BFS.route;BFS.route=h=>{if(h==='dm'&&MEMBERS()){if(document.body.dataset.tab!=='community'){ROUTING=true;try{showTab('community')}finally{ROUTING=false}}CM.kind='dm';SOC.dmCid='';renderCommunity();return true}return r0(h)}})();
// the unread count on the Alerts tab, checked every two minutes while the page is open
async function poll(){if(!me()||!SOC.v2||document.hidden)return;try{await loadNtf();const kb=g('cm_kind');if(kb&&document.body.dataset.tab==='community')kb.innerHTML=feedTabs();const ab=document.querySelector('#appbar [data-k="comm"],#appbar a[href="#community"]');if(ab)ab.classList.toggle('hasnew',NTF.unread>0)}catch(e){}}
setTimeout(poll,8000);setInterval(poll,120000);
Object.assign(window.BFSSOC||{},{notifs:loadNtf});
})();
