/* BFS charts: small SVG charts for stories and pages (line, bars, scatter, dumbbell, odds, versus, fight, spark).
   Every chart is drawn from numbers computed by the data job; nothing here changes a number, it only draws it. */
const BFSC=(()=>{
const W=640,F='var(--cond, system-ui)';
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
 const H=300,L=46,R=118,T=14,B=30;const xs=S.flatMap(s=>s.pts.map(p=>+new Date(p[0]))),ys=S.flatMap(s=>s.pts.map(p=>p[1]));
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
 ends.sort((a,b)=>a.y-b.y);for(let i=1;i<ends.length;i++)if(ends[i].y-ends[i-1].y<14)ends[i].y=ends[i-1].y+14;
 ends.forEach(e=>o+=`<text x="${W-R+8}" y="${e.y+4}" class="bv" fill="${e.c}">${esc(e.n)} ${sgn(e.v)}</text>`);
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
 P.forEach(p=>{o+=`<circle cx="${X(p.x)}" cy="${Y(p.y)}" r="${p.hi?5.5:4}" class="${p.hi?'bdh':'bd'}"><title>${esc(p.label+': '+p.x+', '+yl(p.y))}</title></circle>`;
  if(p.hi||P.length<=16)o+=`<text x="${X(p.x)+7}" y="${Y(p.y)-6}" class="bv">${esc(p.label)}</text>`});
 if(c.x)o+=`<text x="${L+(W-L-R)/2}" y="${H-6}" class="bl" text-anchor="middle">${esc(c.x)}</text>`;
 if(c.y)o+=`<text x="12" y="${T+(H-T-B)/2}" class="bl" transform="rotate(-90 12 ${T+(H-T-B)/2})" text-anchor="middle">${esc(c.y)}</text>`;
 if(c.r!=null)o+=`<text x="${W-R-6}" y="${T+14}" class="bv" text-anchor="end">r = ${(+c.r).toFixed(2)}</text>`;
 return wrap(c.title,o+'</svg>',c.note)}

function dumbbell(c){
 const Rw=c.rows||[];if(!Rw.length)return '';const H=26+Rw.length*40,L=120,R=60,T=24;const all=Rw.flatMap(r=>[r.a,r.b,r.lg]).filter(v=>v!=null);
 let x0=Math.min(...all),x1=Math.max(...all);const p=(x1-x0)*.12||1;x0-=p;x1+=p;const X=v=>L+(W-L-R)*(v-x0)/(x1-x0);
 let o=svgOpen(H,c.title);const lg=c.legend||['Before','After','League'];
 o+=`<circle cx="${L}" cy="10" r="5" class="dba"/><text x="${L+9}" y="14" class="bl">${esc(lg[0])}</text><circle cx="${L+90}" cy="10" r="5" class="dbb"/><text x="${L+99}" y="14" class="bl">${esc(lg[1])}</text><line x1="${L+182}" x2="${L+182}" y1="3" y2="17" class="dbl"/><text x="${L+188}" y="14" class="bl">${esc(lg[2]||'')}</text>`;
 Rw.forEach((r,i)=>{const y=T+18+i*40;const better=(r.good==='low')?r.b<r.a:r.b>r.a;
  o+=`<text x="${L-10}" y="${y+4}" class="bv" text-anchor="end">${esc(r.k)}</text><line x1="${X(r.a)}" x2="${X(r.b)}" y1="${y}" y2="${y}" class="${better?'dbg':'dbw'}" stroke-width="5" stroke-linecap="round"/>`;
  if(r.lg!=null)o+=`<line x1="${X(r.lg)}" x2="${X(r.lg)}" y1="${y-11}" y2="${y+11}" class="dbl"/>`;
  o+=`<circle cx="${X(r.a)}" cy="${y}" r="6" class="dba"><title>${esc(lg[0]+': '+r.a)}</title></circle><circle cx="${X(r.b)}" cy="${y}" r="6" class="dbb"><title>${esc(lg[1]+': '+r.b)}</title></circle>`;
  o+=`<text x="${W-R+8}" y="${y+4}" class="bl">${fmt(r.a)} → ${fmt(r.b)}${c.unit||''}</text>`});
 return wrap(c.title,o+'</svg>',c.note)}

function odds(c){ // two sides of one game: a split bar
 const Rw=c.rows||[];if(Rw.length<2)return '';const H=74,a=Rw[0],b=Rw[1],wa=(W-20)*a.v;let o=svgOpen(H,c.title);
 o+=`<rect x="10" y="26" width="${wa}" height="26" rx="6" fill="${vis(a.c)}"/><rect x="${10+wa}" y="26" width="${W-20-wa}" height="26" rx="6" fill="${vis(b.c)}" opacity=".85"/>`;
 o+=`<text x="12" y="18" class="bv">${esc(a.k)} ${Math.round(a.v*100)}%</text><text x="${W-12}" y="18" class="bv" text-anchor="end">${esc(b.k)} ${Math.round(b.v*100)}%</text>`;
 return wrap(c.title,o+'</svg>',c.note)}

function hbar(c){ // labelled values (odds2: fantasy points etc.)
 const Rw=(c.rows||[]).filter(r=>r.v!=null);if(!Rw.length)return '';const H=12+Rw.length*34,L=130,R=60,mx=Math.max(...Rw.map(r=>r.v),1e-9);let o=svgOpen(H,c.title);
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
 const Rw=c.rows||[];if(!Rw.length)return '';const H=10+Rw.length*30,L=250,R=44,M=L+(W-L-R)/2;let o=svgOpen(H,c.title);
 o+=`<line x1="${M}" x2="${M}" y1="2" y2="${H-4}" class="bz"/>`;
 Rw.forEach((r,i)=>{const y=6+i*30,w=(W-L-R)*(r.v-.5);o+=`<text x="${L-8}" y="${y+15}" class="bv" text-anchor="end">${esc(r.k.length>38?r.k.slice(0,37)+'…':r.k)}</text>`;
  o+=`<rect x="${Math.min(M,M+w)}" y="${y+3}" width="${Math.abs(w)||1}" height="16" rx="4" class="${r.v>=.5?'bp':'bn'}"/><text x="${W-R+4}" y="${y+15}" class="bv">${Math.round(r.v*100)}%</text>`});
 return wrap(c.title,o+'</svg>',c.note||'Right of the line: the first-named fighter is the BFS favourite.')}

function spark(pts,col,w=96,h=26){ // [[date, v]...]
 if(!pts||pts.length<2)return '';const vs=pts.map(p=>p[1]),lo=Math.min(...vs),hi=Math.max(...vs),r=hi-lo||1;
 const d=vs.map((v,i)=>`${i?'L':'M'}${(i*(w-4)/(vs.length-1)+2).toFixed(1)},${(h-3-(v-lo)/r*(h-6)).toFixed(1)}`).join('');
 return `<svg class="bxspk" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><path d="${d}" fill="none" stroke="${vis(col)}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`}

function draw(c){try{return ({line,bars,scatter,dumbbell,odds,odds2:hbar,hbar,versus,fight})[c.type](c)||''}catch(e){console.warn('BFS chart',c&&c.type,e);return ''}}
return {draw,spark,vis,fmt,sgn,esc};
})();

window.BFSC=BFSC;
