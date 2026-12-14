/* BFS charts: small SVG charts for stories and pages (line, bars, scatter, dumbbell, odds, versus, fight, range, calibration,
   correlation bars, percentiles, spark). Charts are drawn narrower on phones so their text stays readable.
   Every chart is drawn from numbers computed by the data job; nothing here changes a number, it only draws it. */
const BFSC=(()=>{
let W=640,SM=false;const F='var(--cond, system-ui)';
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dark=()=>{const t=document.documentElement.dataset.theme;return t?t==='dark':matchMedia('(prefers-color-scheme: dark)').matches};
function lum(h){h=String(h||'888888').replace('#','');if(h.length===3)h=h.split('').map(x=>x+x).join('');const n=parseInt(h,16);if(isNaN(n))return .5;const f=v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)};return .2126*f(n>>16&255)+.7152*f(n>>8&255)+.0722*f(n&255)}
// a team colour that shows up on the current background
function vis(c,alt){c=c&&c!=='#'?(c[0]==='#'?c:'#'+c):'#888888';const L=lum(c);if(dark()&&L<.06)return alt&&lum(alt)>=.06?(alt[0]==='#'?alt:'#'+alt):'#9aa4b2';if(!dark()&&L>.75)return alt&&lum(alt)<=.75?(alt[0]==='#'?alt:'#'+alt):'#5b6472';return c}
// rounding half away from zero (the data job rounds the same way, so a chart, a table and a story always show the same digits)
const rnd=(v,d=1)=>{const k=Math.pow(10,d);return Math.sign(v)*Math.round(Math.abs(v)*k+1e-9)/k};
const fmt=(v,d=1)=>v==null||isNaN(v)?'–':rnd(+v,d).toFixed(d);
const sgn=(v,d=1)=>{if(v==null||isNaN(v))return '–';const r=rnd(+v,d);return (r>0?'+':r<0?'−':'')+Math.abs(r).toFixed(d)};
function ticks(lo,hi,n=5){const span=hi-lo||1,step0=span/n,mag=Math.pow(10,Math.floor(Math.log10(step0))),err=step0/mag,step=(err>=7.5?10:err>=3.5?5:err>=1.5?2:1)*mag;const out=[];for(let v=Math.ceil(lo/step)*step;v<=hi+1e-9;v+=step)out.push(+v.toFixed(10));return out}
function wrap(title,svg,note){return `<figure class="bc">${title?`<figcaption class="bct">${esc(title)}</figcaption>`:''}${svg}${note?`<div class="bcn">${esc(note)}</div>`:''}</figure>`}
function svgOpen(h,label){return `<svg class="bcs" viewBox="0 0 ${W} ${h}" role="img" aria-label="${esc(label||'chart')}" preserveAspectRatio="xMidYMid meet" style="font-family:${F}">`}

function line(c){
 const S=(c.series||[]).filter(s=>s.pts&&s.pts.length);if(!S.length)return '';
 const H=SM?260:300,L=SM?36:46,R=SM?92:118,T=14,B=30;const xs=S.flatMap(s=>s.pts.map(p=>+new Date(p[0]))),ys=S.flatMap(s=>s.pts.map(p=>p[1]));
 const x0=Math.min(...xs),x1=Math.max(...xs),yl=Math.min(...ys,0),yh=Math.max(...ys,0),pad=(yh-yl)*.08||1;const y0=yl-pad,y1=yh+pad;
 const X=v=>L+(W-L-R)*(x1===x0?.5:(v-x0)/(x1-x0)),Y=v=>T+(H-T-B)*(1-(v-y0)/(y1-y0));
 let o=svgOpen(H,c.title);
 for(const t of ticks(y0,y1))o+=`<line x1="${L}" x2="${W-R}" y1="${Y(t)}" y2="${Y(t)}" class="${t===0?'bz':'bg'}"/><text x="${L-6}" y="${Y(t)+4}" class="bl" text-anchor="end">${t>0?'+':''}${+t.toFixed(2)}</text>`;
 const dts=[...new Set(xs)].sort((a,b)=>a-b),every=Math.ceil(dts.length/6);
 dts.forEach((d,i)=>{if(i%every&&i!==dts.length-1)return;const dt=new Date(d);o+=`<text x="${X(d)}" y="${H-10}" class="bl" text-anchor="middle">${dt.toLocaleDateString(undefined,{month:'short',day:'numeric',timeZone:'UTC'})}</text>`});
 const ends=[];
 S.forEach(s=>{const col=vis(s.color);const d=s.pts.map((p,i)=>`${i?'L':'M'}${X(+new Date(p[0])).toFixed(1)},${Y(p[1]).toFixed(1)}`).join('');
  o+=`<path d="${d}" fill="none" stroke="${col}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"><title>${esc(s.name)}</title></path>`;
  const lp=s.pts[s.pts.length-1];o+=`<circle cx="${X(+new Date(lp[0]))}" cy="${Y(lp[1])}" r="3.6" fill="${col}"/>`;ends.push({y:Y(lp[1]),n:s.name,v:lp[1],c:col})});
 if(c.mark){const mx=X(+new Date(c.mark.x));o+=`<line x1="${mx}" x2="${mx}" y1="${T}" y2="${H-B}" class="bmk"/><text x="${mx+4}" y="${T+10}" class="bl">${esc(c.mark.label||'')}</text>`}
 ends.sort((a,b)=>a.y-b.y);for(let i=1;i<ends.length;i++)if(ends[i].y-ends[i-1].y<14)ends[i].y=ends[i-1].y+14;
 ends.forEach(e=>o+=`<text x="${W-R+8}" y="${e.y+4}" class="bv" fill="${e.c}">${esc(SM&&e.n.length>9?e.n.slice(0,8)+'…':e.n)} ${sgn(e.v)}</text>`);
 if(c.y)o+=`<text x="12" y="${T+(H-T-B)/2}" class="bl" transform="rotate(-90 12 ${T+(H-T-B)/2})" text-anchor="middle">${esc(c.y)}</text>`;
 return wrap(c.title,o+'</svg>',c.note)}

function bars(c){
 const D=c.bars||[];if(!D.length)return '';const H=230,L=40,R=10,T=12,B=34;const vs=D.map(d=>d.v),hi=Math.max(...vs,0),lo=Math.min(...vs,0),pad=(hi-lo)*.06||1;
 const y0=lo-pad,y1=hi+pad,Y=v=>T+(H-T-B)*(1-(v-y0)/(y1-y0)),bw=(W-L-R)/D.length;let o=svgOpen(H,c.title);
 for(const t of ticks(y0,y1,4))o+=`<line x1="${L}" x2="${W-R}" y1="${Y(t)}" y2="${Y(t)}" class="${t===0?'bz':'bg'}"/><text x="${L-5}" y="${Y(t)+4}" class="bl" text-anchor="end">${t>0?'+':''}${+t.toFixed(1)}</text>`;
 D.forEach((d,i)=>{const x=L+i*bw+bw*.12,w=Math.max(bw*.76,1.5),y=Y(Math.max(d.v,0)),h=Math.max(Math.abs(Y(d.v)-Y(0)),1);
  o+=`<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="1.5" class="${d.v>=0?'bp':'bn'}${d.hi?' bh':''}"><title>${esc((d.x||'')+': '+sgn(d.v,0)+(d.tip?' ('+d.tip+')':''))}</title></rect>`});
 const every=Math.ceil(D.length/8);D.forEach((d,i)=>{if(i%every&&i!==D.length-1)return;o+=`<text x="${L+i*bw+bw/2}" y="${H-12}" class="bl" text-anchor="middle">${esc(d.x)}</text>`});
 if(c.y)o+=`<text x="10" y="${T+(H-T-B)/2}" class="bl" transform="rotate(-90 10 ${T+(H-T-B)/2})" text-anchor="middle">${esc(c.y)}</text>`;
 return wrap(c.title,o+'</svg>',c.note)}

function scatter(c){
 const P=c.pts||[];if(!P.length)return '';const H=360,L=50,R=16,T=14,B=40;
 const xs=P.map(p=>p.x),ys=P.map(p=>p.y);let x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
 const px=(x1-x0)*.07||1,py=(y1-y0)*.08||.05;x0-=px;x1+=px;y0-=py;y1+=py;if(c.diag){x0=y0=Math.min(x0,y0);x1=y1=Math.max(x1,y1)}
 const X=v=>L+(W-L-R)*(c.inv?(x1-v)/(x1-x0):(v-x0)/(x1-x0)),Y=v=>T+(H-T-B)*(c.inv?(v-y0)/(y1-y0):1-(v-y0)/(y1-y0));
 let o=svgOpen(H,c.title);const yl=v=>c.ypct?Math.round(v*100)+'%':+v.toFixed(2);
 for(const t of ticks(y0,y1,5))o+=`<line x1="${L}" x2="${W-R}" y1="${Y(t)}" y2="${Y(t)}" class="bg"/><text x="${L-6}" y="${Y(t)+4}" class="bl" text-anchor="end">${yl(t)}</text>`;
 for(const t of ticks(x0,x1,6))o+=`<line y1="${T}" y2="${H-B}" x1="${X(t)}" x2="${X(t)}" class="bg"/><text x="${X(t)}" y="${H-B+16}" class="bl" text-anchor="middle">${+t.toFixed(2)}</text>`;
 if(c.fit){const [b0,b1]=c.fit;o+=`<line x1="${X(x0)}" y1="${Y(b0+b1*x0)}" x2="${X(x1)}" y2="${Y(b0+b1*x1)}" class="bf"/>`}
 if(c.diag)o+=`<line x1="${X(x0)}" y1="${Y(x0)}" x2="${X(x1)}" y2="${Y(x1)}" class="bf"/>`;
 if(c.quad){if(x0<0&&x1>0)o+=`<line y1="${T}" y2="${H-B}" x1="${X(0)}" x2="${X(0)}" class="bz"/>`;if(y0<0&&y1>0)o+=`<line x1="${L}" x2="${W-R}" y1="${Y(0)}" y2="${Y(0)}" class="bz"/>`;
  const q=c.quad;o+=`<text x="${W-R-6}" y="${T+14}" class="bq" text-anchor="end">${esc(q[0]||'')}</text><text x="${L+6}" y="${T+14}" class="bq">${esc(q[1]||'')}</text><text x="${L+6}" y="${H-B-8}" class="bq">${esc(q[2]||'')}</text><text x="${W-R-6}" y="${H-B-8}" class="bq" text-anchor="end">${esc(q[3]||'')}</text>`}
 // every dot gets its label: highlighted ones first, then the rest, each in the first spot around its dot that does not
 // cover another label or dot (right, left, above, below); a label with no free spot is left to the key under the chart
 const boxes=P.map(p=>({x:X(p.x)-4.5,y:Y(p.y)-4.5,w:9,h:9})),hit=(a)=>a.x<L||a.x+a.w>W-R+12||a.y<T-6||a.y+a.h>H-B+2||boxes.some(b=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y);
 let lab='',miss=0;P.forEach(p=>{o+=`<circle cx="${X(p.x)}" cy="${Y(p.y)}" r="${p.hi?5.5:4}" class="${p.hi?'bdh':'bd'}"><title>${esc(p.label+': '+p.x+', '+yl(p.y))}</title></circle>`});
 [...P].sort((a,b)=>(b.hi?1:0)-(a.hi?1:0)).forEach(p=>{const cx=X(p.x),cy=Y(p.y),fs=p.hi?11:SM?8.5:9.5,w=String(p.label).length*fs*.6+2,h=fs+1;
  const spots=[[cx+6,cy-h/2],[cx-6-w,cy-h/2],[cx-w/2,cy-7-h],[cx-w/2,cy+7],[cx+5,cy-h-3],[cx-5-w,cy-h-3],[cx+5,cy+3],[cx-5-w,cy+3]];
  const s0=spots.map(([x,y])=>({x,y,w,h})).find(b=>!hit(b));if(!s0){miss++;return}boxes.push(s0);
  lab+=`<text x="${s0.x+1}" y="${s0.y+h-2}" class="${p.hi?'bv':'bvs'}" style="font-size:${fs}px">${esc(p.label)}</text>`});o+=lab;
 if(c.x)o+=`<text x="${L+(W-L-R)/2}" y="${H-6}" class="bl" text-anchor="middle">${esc(c.x)}</text>`;
 if(c.y)o+=`<text x="12" y="${T+(H-T-B)/2}" class="bl" transform="rotate(-90 12 ${T+(H-T-B)/2})" text-anchor="middle">${esc(c.y)}</text>`;
 if(c.r!=null&&!c.quad)o+=`<text x="${W-R-6}" y="${T+14}" class="bv" text-anchor="end">r = ${(+c.r).toFixed(2)}</text>`;
 // the key: every dot by name with its two numbers, so no team is just a dot
 const key=P.length>8?`<details class="bckey"${miss&&P.length<=40?' open':''}><summary>Every ${P.length>12?'team':'point'} on this chart (${P.length})</summary><div>${[...P].sort((a,b)=>c.inv?a.y-b.y:b.y-a.y).map(p=>`<span class="${p.hi?'hi':''}"><b>${esc(p.label)}</b> ${esc(c.xs||c.x||'x')} ${typeof p.x==='number'?+p.x.toFixed(2):esc(p.x)} · ${esc(c.ys||c.y||'y')} ${yl(p.y)}</span>`).join('')}</div></details>`:'';
 return wrap(c.title,o+'</svg>',c.note)+key}

function dumbbell(c){
 const Rw=c.rows||[];if(!Rw.length)return '';const H=26+Rw.length*40,L=SM?96:120,R=SM?70:60,T=24;const all=Rw.flatMap(r=>[r.a,r.b,r.lg]).filter(v=>v!=null);
 let x0=Math.min(...all),x1=Math.max(...all);const p=(x1-x0)*.12||1;x0-=p;x1+=p;const X=v=>L+(W-L-R)*(v-x0)/(x1-x0);
 let o=svgOpen(H,c.title);const lg=c.legend||['Before','After','League'];
 o+=`<circle cx="${L}" cy="10" r="5" class="dba"/><text x="${L+9}" y="14" class="bl">${esc(lg[0])}</text><circle cx="${L+90}" cy="10" r="5" class="dbb"/><text x="${L+99}" y="14" class="bl">${esc(lg[1])}</text><line x1="${L+182}" x2="${L+182}" y1="3" y2="17" class="dbl"/><text x="${L+188}" y="14" class="bl">${esc(lg[2]||'')}</text>`;
 Rw.forEach((r,i)=>{const y=T+18+i*40;const better=(r.good==='low')?r.b<r.a:r.b>r.a;
  o+=`<text x="${L-10}" y="${y+4}" class="bv" text-anchor="end">${esc(r.k)}</text><line x1="${X(r.a)}" x2="${X(r.b)}" y1="${y}" y2="${y}" class="${better?'dbg':'dbw'}" stroke-width="5" stroke-linecap="round"/>`;
  if(r.lg!=null)o+=`<line x1="${X(r.lg)}" x2="${X(r.lg)}" y1="${y-11}" y2="${y+11}" class="dbl"/>`;
  o+=`<circle cx="${X(r.a)}" cy="${y}" r="6" class="dba"><title>${esc(lg[0]+': '+r.a)}</title></circle><circle cx="${X(r.b)}" cy="${y}" r="6" class="dbb"><title>${esc(lg[1]+': '+r.b)}</title></circle>`;
  o+=`<text x="${W-R+8}" y="${y+4}" class="bl">${fmt(r.a)} → ${fmt(r.b)}${c.unit||''}</text>`});
 return wrap(c.title,o+'</svg>',c.note)}

function odds(c){ // two sides of one game: a split bar (soccer: home, draw, away)
 const Rw=c.rows||[];if(Rw.length<2)return '';
 if(Rw.length===3){const H=74,[a,d,b]=Rw,wa=(W-20)*a.v,wd=(W-20)*d.v;let o=svgOpen(H,c.title);
  o+=`<rect x="10" y="26" width="${wa}" height="26" rx="6" fill="${vis(a.c)}"/><rect x="${10+wa}" y="26" width="${wd}" height="26" fill="#8d9cbc" opacity=".45"/><rect x="${10+wa+wd}" y="26" width="${W-20-wa-wd}" height="26" rx="6" fill="${vis(b.c)}" opacity=".85"/>`;
  o+=`<text x="12" y="18" class="bv">${esc(a.k)} ${Math.round(a.v*100)}%</text><text x="${10+wa+wd/2}" y="18" class="bv" text-anchor="middle">${esc(d.k)} ${Math.round(d.v*100)}%</text><text x="${W-12}" y="18" class="bv" text-anchor="end">${esc(b.k)} ${Math.round(b.v*100)}%</text>`;
  return wrap(c.title,o+'</svg>',c.note)}const H=74,a=Rw[0],b=Rw[1],wa=(W-20)*a.v;let o=svgOpen(H,c.title);
 o+=`<rect x="10" y="26" width="${wa}" height="26" rx="6" fill="${vis(a.c)}"/><rect x="${10+wa}" y="26" width="${W-20-wa}" height="26" rx="6" fill="${vis(b.c)}" opacity=".85"/>`;
 o+=`<text x="12" y="18" class="bv">${esc(a.k)} ${Math.round(a.v*100)}%</text><text x="${W-12}" y="18" class="bv" text-anchor="end">${esc(b.k)} ${Math.round(b.v*100)}%</text>`;
 return wrap(c.title,o+'</svg>',c.note)}

function hbar(c){ // labelled values (odds2: fantasy points etc.)
 const Rw=(c.rows||[]).filter(r=>r.v!=null);if(!Rw.length)return '';const H=12+Rw.length*34,L=SM?112:130,R=SM?48:60,mx=Math.max(...Rw.map(r=>r.v),1e-9);let o=svgOpen(H,c.title);
 Rw.forEach((r,i)=>{const y=8+i*34,w=(W-L-R)*Math.max(r.v,0)/mx;o+=`<text x="${L-10}" y="${y+17}" class="bv" text-anchor="end">${esc(r.k)}</text><rect x="${L}" y="${y+4}" width="${w}" height="20" rx="5" class="${i===Rw.length-1?'bh2':'bp2'}"/><text x="${L+w+6}" y="${y+18}" class="bv">${fmt(r.v)}</text>`});
 return wrap(c.title,o+'</svg>',c.note)}

function versus(c){
 const Rw=(c.rows||[]).filter(r=>r.a!=null&&r.b!=null);if(!Rw.length)return '';const H=40+Rw.length*38,M=W/2,mx=Math.max(...Rw.flatMap(r=>[Math.abs(r.a),Math.abs(r.b)]),1);
 const lc=vis(c.lc),rc=vis(c.rc);let o=svgOpen(H,c.title);
 o+=`<text x="${M-70}" y="18" class="bv" text-anchor="end" fill="${lc}">${esc(c.left)}</text><text x="${M+70}" y="18" class="bv" fill="${rc}">${esc(c.right)}</text>`;
 Rw.forEach((r,i)=>{const y=34+i*38,s=(M-90)/mx;o+=`<text x="${M}" y="${y+15}" class="bl" text-anchor="middle">${esc(r.k)}</text>`;
  const wa=Math.abs(r.a)*s,wb=Math.abs(r.b)*s;o+=`<rect x="${M-62-wa}" y="${y+3}" width="${wa}" height="18" rx="4" fill="${lc}" opacity="${r.a<0?.45:1}"/><text x="${M-66-wa}" y="${y+16}" class="bv" text-anchor="end">${sgn(r.a)}</text>`;
  o+=`<rect x="${M+62}" y="${y+3}" width="${wb}" height="18" rx="4" fill="${rc}" opacity="${r.b<0?.45:1}"/><text x="${M+66+wb}" y="${y+16}" class="bv">${sgn(r.b)}</text>`});
 return wrap(c.title,o+'</svg>','Faded bars are below average (negative).')}

function fight(c){ // one row per bout: chance for the first-named fighter, centred at 50%
 const Rw=c.rows||[];if(!Rw.length)return '';const H=10+Rw.length*30,L=SM?170:250,R=44,M=L+(W-L-R)/2,cut=SM?24:38;let o=svgOpen(H,c.title);
 o+=`<line x1="${M}" x2="${M}" y1="2" y2="${H-4}" class="bz"/>`;
 Rw.forEach((r,i)=>{const y=6+i*30,w=(W-L-R)*(r.v-.5);o+=`<text x="${L-8}" y="${y+15}" class="bv" text-anchor="end">${esc(r.k.length>cut?r.k.slice(0,cut-1)+'…':r.k)}</text>`;
  o+=`<rect x="${Math.min(M,M+w)}" y="${y+3}" width="${Math.abs(w)||1}" height="16" rx="4" class="${r.v>=.5?'bp':'bn'}"/><text x="${W-R+4}" y="${y+15}" class="bv">${Math.round(r.v*100)}%</text>`});
 return wrap(c.title,o+'</svg>',c.note||'Right of the line: the first-named fighter is the BFS favourite.')}


function range(c){ // one row per team: the 10th-90th percentile range, the middle, and a marker (e.g. wins so far)
 const Rw=c.rows||[];if(!Rw.length)return '';const H=30+Rw.length*28,L=SM?92:130,R=SM?44:60,T=26;
 const all=Rw.flatMap(r=>[r.lo,r.hi,r.cur]).filter(v=>v!=null);let x0=c.min!=null?c.min:Math.min(...all),x1=c.max!=null?c.max:Math.max(...all);if(c.min==null){const p=(x1-x0)*.05||1;x0-=p;x1+=p}
 const X=v=>L+(W-L-R)*(v-x0)/(x1-x0);let o=svgOpen(H,c.title);
 for(const t of ticks(x0,x1,SM?4:6))o+=`<line x1="${X(t)}" x2="${X(t)}" y1="${T-6}" y2="${H-4}" class="bg"/><text x="${X(t)}" y="${T-10}" class="bl" text-anchor="middle">${+t.toFixed(1)}${c.unit||''}</text>`;
 Rw.forEach((r,i)=>{const y=T+8+i*28,col=vis(r.c);o+=`<text x="${L-8}" y="${y+4}" class="bv" text-anchor="end">${esc(SM&&r.k.length>11?r.k.slice(0,10)+'…':r.k)}</text>`;
  o+=`<line x1="${X(r.lo)}" x2="${X(r.hi)}" y1="${y}" y2="${y}" stroke="${col}" stroke-width="8" stroke-linecap="round" opacity=".45"><title>${esc(r.k+': '+fmt(r.lo,0)+' to '+fmt(r.hi,0))}</title></line>`;
  if(r.cur!=null)o+=`<line x1="${X(r.cur)}" x2="${X(r.cur)}" y1="${y-8}" y2="${y+8}" class="dbl"/>`;
  o+=`<circle cx="${X(r.mid)}" cy="${y}" r="5.5" fill="${col}"><title>${esc(r.k+': '+fmt(r.mid,1))}</title></circle><text x="${W-R+8}" y="${y+4}" class="bv">${fmt(r.mid,c.d==null?1:c.d)}${c.unit||''}</text>`});
 return wrap(c.title,o+'</svg>',c.note)}

function calib(c){ // reliability: for each band of predicted chances, how often it really happened (with the count)
 const Rw=(c.rows||[]).filter(r=>r.n>0);if(!Rw.length)return '';const H=SM?300:330,L=46,R=16,T=14,B=40;const X=v=>L+(W-L-R)*v,Y=v=>T+(H-T-B)*(1-v);
 let o=svgOpen(H,c.title);for(const t of [0,.25,.5,.75,1])o+=`<line x1="${L}" x2="${W-R}" y1="${Y(t)}" y2="${Y(t)}" class="bg"/><text x="${L-6}" y="${Y(t)+4}" class="bl" text-anchor="end">${t*100}%</text><text x="${X(t)}" y="${H-B+16}" class="bl" text-anchor="middle">${t*100}%</text>`;
 o+=`<line x1="${X(0)}" y1="${Y(0)}" x2="${X(1)}" y2="${Y(1)}" class="bf"/>`;const mx=Math.max(...Rw.map(r=>r.n));
 Rw.forEach(r=>{const rr=4+10*Math.sqrt(r.n/mx);o+=`<circle cx="${X(r.p)}" cy="${Y(r.y)}" r="${rr.toFixed(1)}" class="bdh"><title>${esc(`BFS said ${Math.round(r.p*100)}%: happened ${Math.round(r.y*100)}% of ${r.n} games`)}</title></circle>`});
 o+=`<text x="${L+(W-L-R)/2}" y="${H-6}" class="bl" text-anchor="middle">${esc(c.x||'BFS win chance before the game')}</text><text x="12" y="${T+(H-T-B)/2}" class="bl" transform="rotate(-90 12 ${T+(H-T-B)/2})" text-anchor="middle">${esc(c.y||'how often it happened')}</text>`;
 return wrap(c.title,o+'</svg>',c.note)}

function cbar(c){ // signed values around zero (correlations, effects), one row each
 const Rw=c.rows||[];if(!Rw.length)return '';const H=12+Rw.length*32,L=SM?126:200,R=SM?50:60,mx=c.max||Math.max(...Rw.map(r=>Math.abs(r.v)),1e-9),M=L+(W-L-R)/2,s=(W-L-R)/2/mx;
 let o=svgOpen(H,c.title);o+=`<line x1="${M}" x2="${M}" y1="2" y2="${H-4}" class="bz"/>`;
 Rw.forEach((r,i)=>{const y=6+i*32,w=r.v*s;o+=`<text x="${L-8}" y="${y+16}" class="bv" text-anchor="end">${esc(SM&&r.k.length>18?r.k.slice(0,17)+'…':r.k)}</text><rect x="${Math.min(M,M+w)}" y="${y+4}" width="${Math.max(Math.abs(w),1)}" height="18" rx="4" class="${r.v>=0?'bp':'bn'}${r.hi?' bh':''}"/><text x="${W-R+6}" y="${y+17}" class="bv">${sgn(r.v,c.d==null?2:c.d)}</text>`});
 return wrap(c.title,o+'</svg>',c.note)}

function pctl(c){ // percentile bars 0-100 with the 50th marked (a player or team profile)
 const Rw=(c.rows||[]).filter(r=>r.v!=null);if(!Rw.length)return '';const H=12+Rw.length*30,L=SM?84:120,R=SM?40:50;const X=v=>L+(W-L-R)*v/100;
 let o=svgOpen(H,c.title);o+=`<line x1="${X(50)}" x2="${X(50)}" y1="2" y2="${H-4}" class="bz"/>`;
 Rw.forEach((r,i)=>{const y=6+i*30;o+=`<text x="${L-8}" y="${y+15}" class="bv" text-anchor="end">${esc(r.k)}</text><rect x="${L}" y="${y+3}" width="${X(100)-L}" height="16" rx="4" class="bgb"/><rect x="${L}" y="${y+3}" width="${Math.max(X(r.v)-L,1)}" height="16" rx="4" class="${r.v>=50?'bp':'bn'}"/><text x="${W-R+6}" y="${y+15}" class="bv">${Math.round(r.v)}</text>`});
 return wrap(c.title,o+'</svg>',c.note)}

function spark(pts,col,w=96,h=26){ // [[date, v]...]
 if(!pts||pts.length<2)return '';const vs=pts.map(p=>p[1]),lo=Math.min(...vs),hi=Math.max(...vs),r=hi-lo||1;
 const d=vs.map((v,i)=>`${i?'L':'M'}${(i*(w-4)/(vs.length-1)+2).toFixed(1)},${(h-3-(v-lo)/r*(h-6)).toFixed(1)}`).join('');
 return `<svg class="bxspk" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><path d="${d}" fill="none" stroke="${vis(col)}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`}

function draw(c){SM=(window.innerWidth||800)<600;W=SM?400:640;try{return ({line,bars,scatter,dumbbell,odds,odds2:hbar,hbar,versus,fight,range,calib,cbar,pctl})[c.type](c)||''}catch(e){console.warn('BFS chart',c&&c.type,e);return ''}}
return {draw,spark,vis,fmt,sgn,esc};
})();

window.BFSC=BFSC;
