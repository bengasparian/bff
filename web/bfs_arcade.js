/* BFS Play arcade, rebuilt: five skill games drawn on one clean engine, and Spin Draft for the NFL, NBA, NHL and MLB with a
   simulated season. Every outcome is decided by what the player does (timing, aim, power, reading the pitch, wind or
   goalie); the only chance is in the setup the player can see before acting. The games share a fixed 360 x 640 field
   that scales to any screen, so a phone and a laptop play the same game.
   Each game is fn(stageEl, done(score, line), hud(text)) -> {stop()}; bfs_play.js runs them and pays the points. */
(()=>{
const B=BFS,E=BFSC.esc;
const W=360,H=640;
const C={bg1:'#0d1530',bg2:'#050814',ink:'#eef3ff',mute:'#8d9cbc',pink:'#ff4fd8',cyan:'#22d3ee',good:'#3ddc97',bad:'#ff5d6c',gold:'#facc15',line:'rgba(255,255,255,.14)'};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),lerp=(a,b,t)=>a+(b-a)*t,ease=t=>1-Math.pow(1-t,3),easeIn=t=>t*t;

// ------------------------------------------------------------------ the engine
let VIG=null;
function engine(el,G){
 const cv=document.createElement('canvas');cv.className='pgcv';el.innerHTML='';el.appendChild(cv);const c=cv.getContext('2d');
 let sc=1,ox=0,oy=0,raf=0,alive=true,t0=performance.now(),tS=t0,shake=0;const fx=[],pops=[];
 const fit=()=>{const r=el.getBoundingClientRect(),d=Math.min(2.5,window.devicePixelRatio||1),w=r.width,h=Math.max(360,r.height);cv.width=Math.round(w*d);cv.height=Math.round(h*d);cv.style.height=h+'px';
  sc=Math.min(w/W,h/H);ox=(w-W*sc)/2;oy=(h-H*sc)/2;c.setTransform(d*sc,0,0,d*sc,d*ox,d*oy);c.imageSmoothingQuality='high';G._d=d};
 fit();const ro=new ResizeObserver(fit);ro.observe(el);
 const api={c,W,H,now:0,t:()=>(performance.now()-tS)/1000,       // t(): the exact time of a tap or release
  burst(x,y,col,n=18,sp=160){for(let i=0;i<n;i++){const a=Math.random()*Math.PI*2,v=sp*(.35+Math.random()*.65);fx.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-40,life:.7+Math.random()*.4,t:0,col,r:2+Math.random()*2.5})}},
  pop(text,x,y,col,size=34){pops.push({text,x,y,col,size,t:0})},
  shake(a=6){shake=a}};
 const loop=t=>{if(!alive)return;const dt=Math.min(.05,(t-t0)/1000);t0=t;api.now=(t-tS)/1000;
  const d=G._d;c.setTransform(d,0,0,d,0,0);c.clearRect(0,0,cv.width/d,cv.height/d);
  const sx=shake?(Math.random()*2-1)*shake:0,sy=shake?(Math.random()*2-1)*shake:0;shake=Math.max(0,shake-dt*30);
  c.setTransform(d*sc,0,0,d*sc,d*(ox+sx*sc),d*(oy+sy*sc));
  c.save();c.beginPath();c.rect(0,0,W,H);c.clip();G.draw(c,dt,api);if(!VIG){VIG=c.createRadialGradient(W/2,H*.48,H*.28,W/2,H*.5,H*.78);VIG.addColorStop(0,'rgba(0,0,0,0)');VIG.addColorStop(1,'rgba(0,0,0,.45)')}c.fillStyle=VIG;c.fillRect(0,0,W,H);
  for(let i=fx.length-1;i>=0;i--){const p=fx[i];p.t+=dt;if(p.t>p.life){fx.splice(i,1);continue}p.vy+=420*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;c.globalAlpha=1-p.t/p.life;c.fillStyle=p.col;c.beginPath();c.arc(p.x,p.y,p.r,0,7);c.fill()}
  c.globalAlpha=1;for(let i=pops.length-1;i>=0;i--){const p=pops[i];p.t+=dt;if(p.t>1.1){pops.splice(i,1);continue}const k=ease(Math.min(1,p.t*3));c.globalAlpha=p.t>.8?1-(p.t-.8)/.3:1;
   txt(c,p.text,p.x,p.y-20*p.t,p.size*(.7+.3*k),p.col,'center',true)}
  c.globalAlpha=1;c.restore();raf=requestAnimationFrame(loop)};raf=requestAnimationFrame(loop);
 const pt=e=>{const r=cv.getBoundingClientRect();return [((e.clientX-r.left)-ox)/sc,((e.clientY-r.top)-oy)/sc]};
 const dn=e=>{e.preventDefault();try{cv.setPointerCapture(e.pointerId)}catch(_){}G.down&&G.down(...pt(e),api)},up=e=>{e.preventDefault();G.up&&G.up(...pt(e),api)};
 const kd=e=>{if((e.code==='Space'||e.key===' ')&&!e.repeat){e.preventDefault();G.down&&G.down(-1,-1,api)}},ku=e=>{if(e.code==='Space'||e.key===' '){e.preventDefault();G.up&&G.up(-1,-1,api)}};
 cv.addEventListener('pointerdown',dn);cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);addEventListener('keydown',kd);addEventListener('keyup',ku);
 return Object.assign(api,{stop(){alive=false;cancelAnimationFrame(raf);ro.disconnect();removeEventListener('keydown',kd);removeEventListener('keyup',ku)}})}
function txt(c,s,x,y,size,col,al='center',glow=false,w=800){c.font=`italic ${w} ${size}px "Barlow Condensed",Impact,sans-serif`;c.textAlign=al;c.textBaseline='middle';if(glow){c.shadowColor=col;c.shadowBlur=14}c.fillStyle=col;c.fillText(s,x,y);c.shadowBlur=0}
function rr(c,x,y,w,h,r){c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath()}
function sky(c,top,bot){const g=c.createLinearGradient(0,0,0,H);g.addColorStop(0,top||C.bg1);g.addColorStop(1,bot||C.bg2);c.fillStyle=g;c.fillRect(0,0,W,H)}
// the stands: tiers of fans (heads and shoulders in team colors), drawn once per size into a cached layer, with camera flashes
const CROWD={};
function crowd(c,y0,y1,seed){const key=`${y0}|${y1}|${seed}`;let L=CROWD[key];
 if(!L){L=document.createElement('canvas');L.width=W*2;L.height=(y1-y0)*2;const k=L.getContext('2d');k.scale(2,2);let s=seed||7;const R=()=>(s=(s*9301+49297)%233280)/233280;
  const pal=['#ef4444','#f97316','#facc15','#22d3ee','#3b82f6','#a855f7','#ec4899','#e2e8f0','#16a34a','#1e293b'];
  const rows=Math.ceil((y1-y0)/11);for(let r=0;r<rows;r++){const y=r*11,g=k.createLinearGradient(0,y,0,y+11);g.addColorStop(0,`rgba(20,28,52,${.75-r*.02})`);g.addColorStop(1,`rgba(8,12,26,${.9-r*.02})`);k.fillStyle=g;k.fillRect(0,y,W,11);
   const sz=3.2+r*.18;for(let x=(r%2)*4-2;x<W+6;x+=sz*2.3+R()*1.5){if(R()<.08)continue;const col=pal[Math.floor(R()*pal.length)];k.globalAlpha=.55+R()*.35;k.fillStyle=col;k.beginPath();k.ellipse(x,y+10,sz*1.05,sz*.8,0,Math.PI,0);k.fill();k.fillStyle=`hsl(${20+R()*25},${30+R()*30}%,${30+R()*35}%)`;k.beginPath();k.arc(x,y+10-sz*1.2,sz*.62,0,7);k.fill()}
   k.globalAlpha=1;k.fillStyle='rgba(0,0,0,.35)';k.fillRect(0,y+10.2,W,.8)}
  CROWD[key]=L}
 c.drawImage(L,0,y0,W,y1-y0);
 // camera flashes, a few at a time
 const now=performance.now()/1000;for(let i=0;i<5;i++){const ph=(now*.7+i*.37)%1;if(ph<.06){const x=((i*97+Math.floor(now*.7+i*.37)*53)%W+W)%W,y=y0+((i*41+Math.floor(now*.7)*29)%Math.max(1,y1-y0));const g=c.createRadialGradient(x,y,0,x,y,9);g.addColorStop(0,'rgba(255,255,255,.95)');g.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=g;c.fillRect(x-9,y-9,18,18)}}}
// stadium light banks with soft beams
function lights(c,now){for(const x of [46,W-46]){c.save();const beam=c.createLinearGradient(x,20,W/2,H*.55);beam.addColorStop(0,'rgba(255,250,230,.16)');beam.addColorStop(1,'rgba(255,250,230,0)');c.fillStyle=beam;c.beginPath();c.moveTo(x-14,24);c.lineTo(x+14,24);c.lineTo(x<W/2?W*.85:W*.15,H*.62);c.lineTo(x<W/2?W*.35:W*.65,H*.62);c.fill();
  const g=c.createRadialGradient(x,26,2,x,26,120);g.addColorStop(0,'rgba(255,255,255,.55)');g.addColorStop(.25,'rgba(255,245,210,.18)');g.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=g;c.fillRect(x-120,0,240,170);
  c.fillStyle='#1f2937';rr(c,x-20,14,40,20,3);c.fill();for(let i=0;i<4;i++)for(let j=0;j<2;j++){c.fillStyle='#fffbe8';c.shadowColor='#fff7cc';c.shadowBlur=8;c.beginPath();c.arc(x-13+i*8.7,20+j*8,2.6,0,7);c.fill()}c.shadowBlur=0;c.restore()}}
// a ball with light from above and a shadow on the ground
function ball3d(c,x,y,r,base,shadowY){if(shadowY!=null){c.fillStyle='rgba(0,0,0,.28)';c.beginPath();c.ellipse(x,shadowY,r*1.1,r*.35,0,0,7);c.fill()}
 const g=c.createRadialGradient(x-r*.35,y-r*.4,r*.1,x,y,r);g.addColorStop(0,'#ffffff');g.addColorStop(.35,base);g.addColorStop(1,'rgba(0,0,0,.55)');c.fillStyle=base;c.beginPath();c.arc(x,y,r,0,7);c.fill();c.fillStyle=g;c.globalAlpha=.85;c.beginPath();c.arc(x,y,r,0,7);c.fill();c.globalAlpha=1}
function trailDraw(c,T,col){if(T.length<2)return;for(let i=1;i<T.length;i++){c.strokeStyle=col;c.globalAlpha=i/T.length*.45;c.lineWidth=T[i][2]*1.4*(i/T.length);c.lineCap='round';c.beginPath();c.moveTo(T[i-1][0],T[i-1][1]);c.lineTo(T[i][0],T[i][1]);c.stroke()}c.globalAlpha=1}
// a meter: horizontal or vertical, with a sweet zone and a marker
function meter(c,x,y,w,h,v,zone,col,label,vertical){rr(c,x,y,w,h,h/2>6?6:h/2);c.fillStyle='rgba(255,255,255,.08)';c.fill();c.strokeStyle=C.line;c.lineWidth=1;c.stroke();
 if(zone){c.fillStyle='rgba(61,220,151,.38)';if(vertical)c.fillRect(x+1,y+h*(1-zone[1]),w-2,h*(zone[1]-zone[0]));else c.fillRect(x+w*zone[0],y+1,w*(zone[1]-zone[0]),h-2);
  if(zone[2]!=null){c.fillStyle='rgba(61,220,151,.75)';if(vertical)c.fillRect(x+1,y+h*(1-zone[2]-.012),w-2,h*.024);else c.fillRect(x+w*(zone[2]-.012),y+1,w*.024,h-2)}}
 c.fillStyle=col||C.pink;c.shadowColor=col||C.pink;c.shadowBlur=10;if(vertical){const yy=y+h*(1-v);c.fillRect(x-4,yy-2.5,w+8,5)}else{const xx=x+w*v;c.fillRect(xx-2.5,y-4,5,h+8)}c.shadowBlur=0;
 if(label)txt(c,label,vertical?x+w/2:x,vertical?y+h+14:y-10,12,C.mute,vertical?'center':'left',false,700)}
function hint(c,s,now){c.globalAlpha=.65+.35*Math.sin(now*4);txt(c,s,W/2,H-22,15,C.mute,'center',false,600);c.globalAlpha=1}
function banner(c,s,col,now,t){const k=ease(clamp(t*4,0,1));c.save();c.translate(W/2,H*.46);c.scale(.6+.4*k,.6+.4*k);c.globalAlpha=t>1.2?Math.max(0,1-(t-1.2)*3):1;txt(c,s,0,0,46,col,'center',true,900);c.restore();c.globalAlpha=1}

// ------------------------------------------------------------------ Free Throw: hold to load the shot, release in the green; the rim sways
function FT(el,done,hud){const N=10;let shot=0,pts=0,phase='ready',hold=0,h0=0,sway=0,ball=null,res=null,resT=0,streak=0;
 const tick=()=>hud(`Shot ${Math.min(shot+1,N)}/${N} · ${pts} pts${streak>1?` · ${streak} in a row`:''}`);tick();
 const hx=W/2,hy=168,fillT=()=>Math.max(.55,1.05-shot*.05),swaySp=()=>1.4+shot*.22,zoneW=()=>Math.max(.05,.11-shot*.006);
 const G={draw(c,dt,A){const now=A.now;sky(c,'#14203f','#060a16');crowd(c,0,120,3);lights(c,now);
  // the floor and the key, in perspective
  c.fillStyle='#2a1d12';c.beginPath();c.moveTo(0,H);c.lineTo(0,330);c.lineTo(W,330);c.lineTo(W,H);c.fill();
  const fg=c.createLinearGradient(0,330,0,H);fg.addColorStop(0,'#5b3b1d');fg.addColorStop(1,'#a0703f');c.fillStyle=fg;c.fillRect(0,330,W,H-330);
  c.strokeStyle='rgba(255,255,255,.12)';for(let i=0;i<14;i++){c.beginPath();c.moveTo(i*30-60,H);c.lineTo(hx+(i*30-60-hx)*.35,330);c.stroke()}
  c.fillStyle='rgba(255,79,216,.18)';c.beginPath();c.moveTo(hx-70,340);c.lineTo(hx+70,340);c.lineTo(hx+120,560);c.lineTo(hx-120,560);c.fill();
  c.strokeStyle='rgba(255,255,255,.75)';c.lineWidth=3;c.beginPath();c.moveTo(hx-70,340);c.lineTo(hx-120,560);c.lineTo(hx+120,560);c.lineTo(hx+70,340);c.stroke();c.beginPath();c.ellipse(hx,560,120,26,0,Math.PI,0,true);c.stroke();
  // the backboard and the rim (the rim sways while you aim)
  if(phase==='ready'||phase==='hold')sway=Math.sin(now*swaySp())*.5+Math.sin(now*swaySp()*1.7+1)*.18;
  const rx=hx+sway*70;
  c.fillStyle='rgba(255,255,255,.92)';rr(c,hx-78,hy-96,156,100,6);c.fill();c.strokeStyle=C.pink;c.lineWidth=4;c.strokeRect(hx-28,hy-52,56,42);
  c.fillStyle='#9ca3af';c.fillRect(hx-4,hy+4,8,28);
  c.strokeStyle='#f97316';c.lineWidth=5;c.beginPath();c.ellipse(rx,hy+10,30,7,0,0,Math.PI*2);c.stroke();
  const rip=res&&res.k==='swish'?Math.max(0,1-(now-resT)*2):0;c.strokeStyle='rgba(255,255,255,.7)';c.lineWidth=1.5;
  for(let i=-3;i<=3;i++){c.beginPath();c.moveTo(rx+i*9,hy+14);c.quadraticCurveTo(rx+i*7+rip*6*Math.sin(now*30+i),hy+34,rx+i*5,hy+52);c.stroke()}
  for(let j=1;j<4;j++){c.beginPath();c.ellipse(rx,hy+14+j*12,28-j*4,4,0,0,Math.PI*2);c.stroke()}
  // the meter
  const zw=zoneW(),z0=.8-zw/2;meter(c,W-40,250,18,260,phase==='hold'?hold:0,[z0,z0+zw,.8],C.pink,'POWER',true);
  // the ball: in the hands, or in the air on its arc
  let bx=hx,by=560,br=24;
  if(ball){ball.t+=dt;const k=clamp(ball.t/ball.dur,0,1);const tx=ball.tx,ty=ball.ty;bx=lerp(hx,tx,k);by=lerp(560,ty,k)-Math.sin(k*Math.PI)*ball.arc;br=lerp(24,11,k);
   if(k>=1&&!res){res={k:ball.k};resT=now;const P={swish:['SWISH!',C.cyan,10],make:['BUCKET',C.good,8],rim:['RIM OUT',C.bad,0],brick:[ball.long?'LONG':'SHORT',C.bad,0],air:['AIRBALL',C.bad,0]}[ball.k];
    pts+=P[2];streak=P[2]?streak+1:0;A.pop(P[0],W/2,250,P[1],40);if(P[2]){A.burst(rx,hy+30,ball.k==='swish'?C.cyan:C.good,26)}else A.shake(5);tick()}
   if(res){const q=now-resT;if(res.k==='swish'||res.k==='make'){bx=rx;by=hy+20+q*260;br=11}else if(res.k==='rim'){bx=rx+ball.side*(30+q*120);by=hy+10-Math.sin(clamp(q*3,0,Math.PI))*40+q*q*300}
    if(q>.95){ball=null;res=null;shot++;tick();if(shot>=N){done(pts,`${pts} points from ${N} free throws${pts>=90?'. Automatic.':'.'}`);return}phase='ready';hold=0}}}
  if(phase==='hold')hold=Math.min(1.12,(now-h0)/fillT());
  const bg=c.createRadialGradient(bx-br*.35,by-br*.35,br*.2,bx,by,br);bg.addColorStop(0,'#fb923c');bg.addColorStop(1,'#c2410c');c.fillStyle=bg;c.beginPath();c.arc(bx,by,br,0,7);c.fill();
  c.strokeStyle='#431407';c.lineWidth=1.4;c.beginPath();c.arc(bx,by,br,0,7);c.moveTo(bx-br,by);c.lineTo(bx+br,by);c.moveTo(bx,by-br);c.lineTo(bx,by+br);c.stroke();
  if(phase==='ready')hint(c,'Hold to load the shot · release in the green',now);if(phase==='hold')hint(c,'Release!',now)},
 down(x,y,A){if(phase==='ready'){phase='hold';hold=0;h0=A.t()}},
 up(x,y,A){if(phase!=='hold')return;hold=Math.min(1.12,(A.t()-h0)/fillT());phase='fly';const zw=zoneW(),pe=(hold-.8)/(zw/2),ae=sway/.22;const e=Math.hypot(pe,ae);
  // the outcome follows the release: perfect power and the rim centred = swish
  const k=e<.45?'swish':e<1?'make':e<1.6?'rim':Math.abs(pe)>Math.abs(ae)*1.4?'brick':'air';
  const rx=W/2+sway*70;ball={t:0,dur:.9,arc:150+clamp(pe,-1.5,1.5)*25,tx:k==='brick'?rx+ae*8:k==='air'?rx+ae*40:rx+(k==='rim'?Math.sign(ae||1)*14:0),ty:k==='brick'?(pe>0?hy-30:hy+40):hy+10,k,long:pe>0,side:Math.sign(ae||pe||1)}}};
 return engine(el,G)}

// ------------------------------------------------------------------ Penalty Shootout: press where to shoot, hold for power, release
function PK(el,done,hud){const N=5;let kick=0,goals=0,phase='aim',tgt=null,pw=0,p0=0,shot=null,res=null,resT=0;
 const tick=()=>hud(`Kick ${Math.min(kick+1,N)}/${N} · ${goals*20} pts`);tick();
 const gx=40,gy=170,gw=280,gh=110;   // the goal mouth
 // the keeper: reacts after a beat and covers ground at a set speed (both a little better each kick); a clean strike into a
// corner (over 115 px from him) always beats him, a shot near him never does
const react=()=>.26-kick*.008,kspd=()=>330+kick*12,reach=()=>28;
 const G={draw(c,dt,A){const now=A.now;sky(c,'#0f2a1d','#04110b');crowd(c,0,110,11);lights(c,now);
  for(let i=0;i<8;i++){c.fillStyle=i%2?'#166534':'#15803d';c.fillRect(0,300+i*45,W,45)}
  c.strokeStyle='rgba(255,255,255,.7)';c.lineWidth=3;c.beginPath();c.moveTo(10,gy+gh+12);c.lineTo(W-10,gy+gh+12);c.stroke();c.strokeRect(gx-30,gy+gh+12,gw+60,90);c.beginPath();c.arc(W/2,520,4,0,7);c.fillStyle='#fff';c.fill();
  // the net and the frame
  c.fillStyle='rgba(255,255,255,.05)';c.fillRect(gx,gy,gw,gh);c.strokeStyle='rgba(255,255,255,.14)';c.lineWidth=1;for(let x=gx;x<=gx+gw;x+=14){c.beginPath();c.moveTo(x,gy);c.lineTo(x,gy+gh);c.stroke()}for(let y=gy;y<=gy+gh;y+=14){c.beginPath();c.moveTo(gx,y);c.lineTo(gx+gw,y);c.stroke()}
  c.strokeStyle='#fff';c.lineWidth=6;c.beginPath();c.moveTo(gx,gy+gh+12);c.lineTo(gx,gy);c.lineTo(gx+gw,gy);c.lineTo(gx+gw,gy+gh+12);c.stroke();
  // the keeper: sways on his line, dives once the ball is struck
  let kx=W/2+Math.sin(now*1.3)*10,ky=gy+gh-30,ang=0;
  if(shot){const t=now-shot.t0,go=Math.max(0,t-react()),dist=Math.hypot(shot.x-shot.k0x,shot.y-shot.k0y),mv=Math.min(dist,go*kspd()),u=dist?mv/dist:0;kx=shot.k0x+(shot.x-shot.k0x)*u;ky=shot.k0y+(shot.y-shot.k0y)*u;ang=clamp((shot.x-shot.k0x)/120,-1.2,1.2)*Math.min(1,go*5)}
  c.save();c.translate(kx,ky);c.rotate(ang);c.fillStyle=C.cyan;rr(c,-15,-26,30,48,8);c.fill();c.beginPath();c.arc(0,-36,10,0,7);c.fill();c.fillStyle='#0e7490';c.fillRect(-46,-24,30,10);c.fillRect(16,-24,30,10);c.fillStyle='#fff';c.beginPath();c.arc(-48,-19,7,0,7);c.arc(48,-19,7,0,7);c.fill();c.restore();
  // aim marker and power
  if(tgt&&!shot){c.strokeStyle=C.pink;c.lineWidth=3;c.beginPath();c.arc(tgt[0],tgt[1],14,0,7);c.stroke();c.beginPath();c.moveTo(tgt[0]-22,tgt[1]);c.lineTo(tgt[0]+22,tgt[1]);c.moveTo(tgt[0],tgt[1]-22);c.lineTo(tgt[0],tgt[1]+22);c.stroke()}
  if(phase==='hold')pw=Math.min(1.1,(now-p0)/.85);
  meter(c,40,588,280,14,phase==='hold'?pw:shot?shot.p:0,[.72,.9,.81],C.pink,'POWER (over 90% sails high)');
  // the ball
  let bx=W/2,by=520,br=13;
  if(shot){const t=now-shot.t0,k=clamp(t/shot.dur,0,1);bx=lerp(W/2,shot.x,ease(k));by=lerp(520,shot.y,ease(k))-Math.sin(k*Math.PI)*18;br=lerp(13,8,k);
   if(k>=1&&!res){const inG=shot.x>gx+6&&shot.x<gx+gw-6&&shot.y>gy+6&&shot.y<gy+gh+10;const kd=Math.hypot(shot.x-kx,shot.y-(ky-10));
    res=!inG?(shot.y<=gy+6?'OVER THE BAR':'WIDE'):kd<reach()?'SAVED':'GOAL';resT=now;if(window.__arcdbg)window.__arcdbg.push({res,p:+shot.p.toFixed(3),x:Math.round(shot.x),y:Math.round(shot.y),kx:Math.round(kx),ky:Math.round(ky),kd:Math.round(kd),dur:+shot.dur.toFixed(3)});
    if(res==='GOAL'){goals++;const corner=Math.min(shot.x-gx,gx+gw-shot.x)<40&&shot.y<gy+45;A.pop(corner?'TOP BINS!':'GOAL!',W/2,120,C.good,44);A.burst(shot.x,shot.y,C.good,30);A.shake(4)}else{A.pop(res,W/2,120,C.bad,36);A.shake(6)}tick()}
   if(res&&now-resT>1.1){shot=null;res=null;tgt=null;phase='aim';kick++;tick();if(kick>=N){done(goals*20,`${goals} of ${N} penalties.`);return}}}
  c.fillStyle='#fff';c.beginPath();c.arc(bx,by,br,0,7);c.fill();c.fillStyle='#111';for(let i=0;i<5;i++){const a=i*1.256+now*(shot?14:0);c.beginPath();c.arc(bx+Math.cos(a)*br*.55,by+Math.sin(a)*br*.55,br*.22,0,7);c.fill()}
  if(phase==='aim')hint(c,'Press where you want to shoot, hold for power',now);if(phase==='hold')hint(c,'Release in the green',now)},
 down(x,y,A){if(phase!=='aim')return;if(x<0){x=W/2;y=gy+gh/2}tgt=[clamp(x,gx-30,gx+gw+30),clamp(y,gy-30,gy+gh+20)];phase='hold';pw=0;p0=A.t()},
 up(x,y,A){if(phase!=='hold')return;pw=Math.min(1.1,(A.t()-p0)/.85);phase='shot';const p=pw,ex=p>.9?(p-.9)*420:0;
  // power: weak shots are slow (easier to save), over 90% the ball rises by how much too hard it was struck
  const sp=p<.72?380+p*300:p<=.9?760+((p-.72)/.18)*140:900;
  shot={t0:G._now(),p,x:tgt[0],y:tgt[1]-ex,k0x:W/2,k0y:gy+gh-30,dur:Math.hypot(tgt[0]-W/2,tgt[1]-520)/sp}}};
 const run=engine(el,G);G._now=()=>run.now;return run}

// ------------------------------------------------------------------ Home Run Derby: read the pitch, time the swing
function HR(el,done,hud){const N=10,TR=[];let n=0,hrs=0,longest=0,p=null,sw=null,res=null,resT=0;
 const tick=()=>hud(`Pitch ${Math.min(n+1,N)}/${N} · ${hrs} HR · ${hrs*10} pts`);tick();
 const plate=[W/2,560],mound=[W/2,236];
 const PT=[{k:'Fastball',v:1,dur:.52,col:'#ffffff',drop:0},{k:'Changeup',v:.7,dur:.78,col:'#ffffff',drop:10},{k:'Curveball',v:.8,dur:.66,col:'#ffffff',drop:46}];
 let seq=[];const next=now=>{if(!seq.length)seq=[0,1,0,2,0,1,2,0,1,0].map(i=>PT[i]);const t=seq.shift();p={t0:now+1.1,...t,rel:now+.9}};
 const G={draw(c,dt,A){const now=A.now;if(!p&&!res)next(now);sky(c,'#0b1734','#030712');crowd(c,0,150,21);lights(c,now);
  // outfield wall, warning track, grass with mowing stripes, the infield dirt and the foul lines
  c.fillStyle='#0f3d26';c.fillRect(0,150,W,40);c.fillStyle='#facc15';c.fillRect(0,150,W,2);
  c.fillStyle='#8a5a2b';c.beginPath();c.moveTo(-40,H);c.lineTo(W/2-60,176);c.lineTo(W/2+60,176);c.lineTo(W+40,H);c.fill();
  for(let i=0;i<12;i++){const a=i/12,b=(i+1)/12,yA=lerp(186,H,a*a),yB=lerp(186,H,b*b),wA=lerp(54,W*.75,a*a),wB=lerp(54,W*.75,b*b);c.fillStyle=i%2?'#1c6b3a':'#237d45';c.beginPath();c.moveTo(W/2-wA,yA);c.lineTo(W/2+wA,yA);c.lineTo(W/2+wB,yB);c.lineTo(W/2-wB,yB);c.fill()}
  c.fillStyle='#9a6634';c.beginPath();c.moveTo(W/2,612);c.lineTo(W/2+168,262);c.lineTo(W/2,196);c.lineTo(W/2-168,262);c.fill();
  c.fillStyle='#21774a';c.beginPath();c.moveTo(W/2,552);c.lineTo(W/2+112,266);c.lineTo(W/2,214);c.lineTo(W/2-112,266);c.fill();
  c.strokeStyle='rgba(255,255,255,.85)';c.lineWidth=2;c.beginPath();c.moveTo(W/2,585);c.lineTo(W/2+183,190);c.moveTo(W/2,585);c.lineTo(W/2-183,190);c.stroke();
  for(const [x,y] of [[W/2+150,262],[W/2,204],[W/2-150,262]]){c.fillStyle='#fff';c.save();c.translate(x,y);c.scale(1,.55);c.rotate(Math.PI/4);c.fillRect(-5,-5,10,10);c.restore()}
  c.strokeStyle='#facc15';c.lineWidth=3;c.beginPath();c.arc(W/2,820,690,Math.PI*1.36,Math.PI*1.64);c.stroke();
  for(const [d,a] of [[330,1.38],[400,1.5],[330,1.62]]){txt(c,String(d),W/2+Math.cos(Math.PI*a)*700,820+Math.sin(Math.PI*a)*700+16,13,C.gold,'center',false,700)}
  c.fillStyle='#a16207';c.beginPath();c.ellipse(mound[0],mound[1]+8,44,10,0,0,7);c.fill();c.beginPath();c.ellipse(W/2,580,110,34,0,0,7);c.fill();
  c.fillStyle='#fff';c.beginPath();c.moveTo(plate[0]-16,plate[1]);c.lineTo(plate[0]+16,plate[1]);c.lineTo(plate[0]+16,plate[1]+6);c.lineTo(plate[0],plate[1]+14);c.lineTo(plate[0]-16,plate[1]+6);c.fill();
  c.strokeStyle='rgba(255,255,255,.35)';c.lineWidth=1.5;c.strokeRect(plate[0]-34,plate[1]-104,68,82);
  // the pitcher: the windup tells you when the ball comes, the arm speed tells you how fast
  const wind=p?clamp((now-(p.rel-.9))/.9,0,1):0;c.save();c.translate(mound[0],mound[1]);
  c.fillStyle='rgba(0,0,0,.3)';c.beginPath();c.ellipse(0,4,18,5,0,0,7);c.fill();
  c.strokeStyle='#e5e7eb';c.lineWidth=6;c.lineCap='round';const kick=Math.sin(clamp(wind,0,1)*Math.PI);c.beginPath();c.moveTo(-4,-8);c.lineTo(-7,2);c.moveTo(4,-8);c.lineTo(5+kick*10,2-kick*14);c.stroke();
  const jg=c.createLinearGradient(-11,-40,11,-8);jg.addColorStop(0,'#f8fafc');jg.addColorStop(1,'#cbd5e1');c.fillStyle=jg;rr(c,-11,-40,22,34,7);c.fill();c.fillStyle=C.pink;c.fillRect(-11,-30,22,3);
  c.fillStyle='#e0b48a';c.beginPath();c.arc(0,-47,7.5,0,7);c.fill();c.fillStyle='#1e3a8a';c.beginPath();c.arc(0,-50,8,Math.PI,0);c.fill();c.fillRect(-2,-51,12,3);
  c.fillStyle='#7c4a1e';c.beginPath();c.arc(-13,-26,6,0,7);c.fill();
  c.strokeStyle='#f1f5f9';c.lineWidth=6;const arm=-2.6+wind*(p?3.6*p.v:0);c.beginPath();c.moveTo(7,-34);c.lineTo(7+Math.cos(arm)*22,-34+Math.sin(arm)*22);c.stroke();c.restore();
  let bx=-99,by=-99,br=0;
  if(p&&!sw&&!res){const k=(now-p.t0)/p.dur;if(k>=0){bx=lerp(mound[0],plate[0],k);by=lerp(mound[1]-30,plate[1]-50,k)+p.drop*k*k;br=lerp(3,10,clamp(k,0,1.3))}
   if(k>1.35){res={k:'STRIKE',col:C.bad};resT=now;A.pop('STRIKE',W/2,330,C.bad,40)}}
  if(sw){const q=now-sw.t;if(sw.hit){const k=clamp(q/1.4,0,1);bx=lerp(plate[0],W/2+sw.dir*150,k);by=lerp(plate[1]-50,140-sw.ft/12,ease(k))-Math.sin(k*Math.PI)*120;br=lerp(10,2,k)}
   else{const k=(now-p.t0)/p.dur;bx=lerp(mound[0],plate[0],k);by=lerp(mound[1]-30,plate[1]-50,k)+p.drop*k*k;br=lerp(3,10,clamp(k,0,1.3))}
   if(!res&&q>(sw.hit?1.4:.6)){res=sw.res;resT=now;A.pop(res.k,W/2,330,res.col,res.k.length>12?30:40);if(res.hr){A.burst(bx,by,C.gold,30);A.shake(4)}}}
  if(br>0){TR.push([bx,by,br]);if(TR.length>9)TR.shift();trailDraw(c,TR,'#ffffff');ball3d(c,bx,by,br,'#f8fafc',sw&&sw.hit?null:by+br*2.2);c.strokeStyle='#ef4444';c.lineWidth=1;c.beginPath();c.arc(bx-br*.4,by,br*.7,-.9,.9);c.stroke()}else TR.length=0;
  // the bat
  c.save();c.translate(plate[0]+62,plate[1]-20);c.fillStyle='rgba(0,0,0,.3)';c.beginPath();c.ellipse(0,18,22,6,0,0,7);c.fill();c.strokeStyle='#e5e7eb';c.lineWidth=8;c.lineCap='round';c.beginPath();c.moveTo(-5,-4);c.lineTo(-10,16);c.moveTo(5,-4);c.lineTo(8,16);c.stroke();
  c.fillStyle='#1d4ed8';rr(c,-12,-40,24,38,8);c.fill();c.fillStyle='#e0b48a';c.beginPath();c.arc(-2,-48,8,0,7);c.fill();c.fillStyle='#111827';c.beginPath();c.arc(-2,-51,9,Math.PI*.95,Math.PI*2.05);c.fill();c.restore();
  c.save();c.translate(plate[0]+46,plate[1]-40);const sa=sw?clamp((now-sw.t)/.14,0,1):0;c.rotate(-1.1+sa*-2.4);const bg=c.createLinearGradient(-4,0,5,0);bg.addColorStop(0,'#b07a3c');bg.addColorStop(.5,'#e8bf80');bg.addColorStop(1,'#9c6a30');c.fillStyle=bg;rr(c,-4,-74,9,78,4);c.fill();c.restore();
  if(res&&now-resT>1.2){if(res.hr){hrs++;longest=Math.max(longest,sw.ft)}n++;res=null;sw=null;p=null;tick();if(n>=N){done(hrs*10,`${hrs} home runs${longest?`, longest ${longest} ft`:''}.`);return}}
  if(!sw&&!res)hint(c,'Tap (or Space) to swing as the ball reaches the plate',now)},
 down(x,y,A){if(sw||res||!p)return;const now=A.t(),k=(now-p.t0)/p.dur;if(k<.2){sw={t:now,hit:false,res:{k:'STRIKE',col:C.bad}};return}
  // contact: perfect when the ball is at the plate; each 10 ms early or late costs about 15 feet and pulls it toward a foul line
  const err=(k-1)*p.dur*1000;const ae=Math.abs(err);
  if(ae>95){sw={t:now,hit:false,res:{k:err<0?'FOUL (EARLY)':'FOUL (LATE)',col:C.bad}};return}
  const ft=Math.round(445-ae*1.45);const hr=ft>=380;sw={t:now,hit:true,dir:clamp(-err/70,-1,1),ft,res:{k:hr?`HOME RUN · ${ft} FT`:ft>=300?`FLY OUT · ${ft} FT`:`GROUNDER`,col:hr?C.good:C.mute,hr}}}};
 return engine(el,G)}

// ------------------------------------------------------------------ Field Goal: aim against the wind, then power
function FG(el,done,hud){const D=[25,30,35,40,45,50,55,60],V=[8,10,11,12,13,14,15,17];let i=0,pts=0,phase='aim',aim=.5,pow=0,t=0,wind=0,kick=null,res=null,resT=0;
 const WINDS=[3,-6,9,-4,12,-14,8,-17];const tick=()=>hud(`Kick ${Math.min(i+1,8)}/8 · ${D[Math.min(i,7)]} yd · ${pts} pts`);
 const need=()=>clamp(.42+(D[i]-25)*.0125,0,.9);wind=WINDS[0];tick();
 // where the ball ends up sideways, in feet from the middle of the uprights (18.5 ft apart)
 const drift=()=>(aim-.5)*44+wind*D[i]*.022;
 const G={draw(c,dt,A){const now=A.now;t+=dt;sky(c,'#101b3b','#050814');crowd(c,0,120,31);lights(c,now);
  c.fillStyle='#166534';c.beginPath();c.moveTo(-60,H);c.lineTo(W/2-60,160);c.lineTo(W/2+60,160);c.lineTo(W+60,H);c.fill();
  c.strokeStyle='rgba(255,255,255,.4)';c.lineWidth=2;for(let k=0;k<9;k++){const y=lerp(170,H,Math.pow(k/8,1.7)),half=lerp(60,W/2+60,Math.pow(k/8,1.7));c.beginPath();c.moveTo(W/2-half,y);c.lineTo(W/2+half,y);c.stroke()}
  const ux=W/2,uy=180,uw=58;c.strokeStyle='#facc15';c.lineWidth=5;c.lineCap='round';c.beginPath();c.moveTo(ux,uy+60);c.lineTo(ux,uy);c.moveTo(ux-uw/2,uy);c.lineTo(ux+uw/2,uy);c.moveTo(ux-uw/2,uy);c.lineTo(ux-uw/2,uy-110);c.moveTo(ux+uw/2,uy);c.lineTo(ux+uw/2,uy-110);c.stroke();
  // wind: arrow and flag
  rr(c,W/2-70,20,140,40,10);c.fillStyle='rgba(0,0,0,.45)';c.fill();txt(c,`${wind>0?'→':wind<0?'←':'·'} WIND ${Math.abs(wind)} MPH`,W/2,40,18,C.cyan,'center',false,800);
  for(let k=0;k<6;k++){c.fillStyle=k%2?'#fff':C.pink;c.fillRect(ux+uw/2+6+k*7*Math.sign(wind||1),uy-106+Math.sin(now*8+k)*2,6,8)}
  if(phase==='aim')aim=.5+.5*Math.sin(t*(1.6+i*.18));if(phase==='pow'){const q=(t*(1.1+i*.08))%2;pow=q<1?q:2-q}
  const az=clamp(.5-wind*D[i]*.022/44,0,1);meter(c,40,560,280,14,aim,[clamp(az-.05,0,1),clamp(az+.05,0,1),az],C.cyan,'AIM (lean into the wind)');
  meter(c,40,600,280,14,phase==='aim'?0:pow,[need(),Math.min(1,need()+.1),null],C.pink,'POWER (too much hooks it)');
  let bx=W/2,by=470,s=1;
  if(kick){const k=clamp((now-kick.t0)/1.15,0,1);bx=lerp(W/2,ux+kick.dx*uw/18.5,ease(k));by=lerp(470,kick.short?uy+20:uy-70,ease(k))-Math.sin(k*Math.PI)*90;s=lerp(1,.35,k);
   if(k>=1&&!res){res=kick.good?'GOOD':kick.short?'SHORT':kick.dx<0?'WIDE LEFT':'WIDE RIGHT';resT=now;if(kick.good){pts+=V[i];A.pop(`IT'S GOOD! +${V[i]}`,W/2,300,C.good,38);A.burst(bx,by,C.good,24)}else{A.pop(res,W/2,300,C.bad,38);A.shake(5)}tick()}
   if(res&&now-resT>1.1){res=null;kick=null;i++;phase='aim';t=0;pow=0;if(i>=8){done(pts,`${pts} points from 8 kicks.`);return}wind=WINDS[i];tick()}}
  c.save();c.translate(bx,by);c.rotate(kick?now*12:0);c.fillStyle='#92400e';c.beginPath();c.ellipse(0,0,14*s,9*s,0,0,7);c.fill();c.strokeStyle='#fff';c.lineWidth=1.5*s;c.beginPath();c.moveTo(-5*s,0);c.lineTo(5*s,0);c.stroke();c.restore();
  hint(c,phase==='aim'?'Tap to lock the aim':phase==='pow'?'Tap to set the power':'',now)},
 down(){if(kick)return;if(phase==='aim'){phase='pow';pow=0;t=0;return}if(phase==='pow'){phase='fly';const over=Math.max(0,pow-(need()+.1)),a0=drift();
  // over-hitting it hooks the ball further the way it was already leaning
  const dx=a0+Math.sign(a0||1)*over*60,short=pow<need();kick={t0:G._now(),dx,short,good:!short&&Math.abs(dx)<9.25}}}};
 const run=engine(el,G);G._now=()=>run.now;return run}

// ------------------------------------------------------------------ Shootout: the goalie shifts with you; shoot where he is not
function SO(el,done,hud){const N=5;let n=0,g=0,shot=null,res=null,resT=0,gx0=W/2;
 const tick=()=>hud(`Shot ${Math.min(n+1,N)}/${N} · ${g*20} pts`);tick();
 const nx=60,ny=210,nw=240,nh=100,react=()=>.16-n*.01,gsp=()=>520+n*35;
 const G={draw(c,dt,A){const now=A.now;sky(c,'#0c1a2e','#04070f');crowd(c,0,130,41);lights(c,now);
  const ice=c.createLinearGradient(0,150,0,H);ice.addColorStop(0,'#dbeafe');ice.addColorStop(1,'#f8fafc');c.fillStyle=ice;c.fillRect(0,150,W,H-150);
  c.fillStyle='rgba(239,68,68,.6)';c.fillRect(0,ny+nh+10,W,4);c.fillStyle='rgba(37,99,235,.55)';c.fillRect(0,470,W,10);c.fillStyle='rgba(56,189,248,.35)';c.beginPath();c.ellipse(W/2,ny+nh+12,96,32,0,0,Math.PI);c.fill();
  // the net
  c.fillStyle='rgba(15,23,42,.12)';c.fillRect(nx,ny,nw,nh);c.strokeStyle='rgba(15,23,42,.25)';c.lineWidth=1;for(let x=nx;x<=nx+nw;x+=12){c.beginPath();c.moveTo(x,ny);c.lineTo(x,ny+nh);c.stroke()}for(let y=ny;y<=ny+nh;y+=12){c.beginPath();c.moveTo(nx,y);c.lineTo(nx+nw,y);c.stroke()}
  c.strokeStyle='#dc2626';c.lineWidth=7;c.beginPath();c.moveTo(nx,ny+nh+8);c.lineTo(nx,ny);c.lineTo(nx+nw,ny);c.lineTo(nx+nw,ny+nh+8);c.stroke();
  // the goalie glides post to post (faster every shot), then reacts to the shot
  let gx=W/2+Math.sin(now*(1.2+n*.25))*82;
  if(shot){const q=now-shot.t0,go=Math.max(0,q-react());gx=shot.gx+clamp(shot.x-shot.gx,-go*gsp(),go*gsp())}
  const gy=ny+nh-26;c.save();c.translate(gx,gy);c.fillStyle='#1e3a8a';rr(c,-30,-10,60,34,10);c.fill();c.fillStyle='#2563eb';rr(c,-16,-44,32,40,10);c.fill();
  c.fillStyle='#e5e7eb';c.beginPath();c.arc(0,-54,11,0,7);c.fill();c.fillStyle='#f8fafc';rr(c,-40,-30,14,18,4);c.fill();rr(c,26,-34,16,16,8);c.fill();c.restore();
  // the puck
  let px=W/2,py=560;if(shot){const k=clamp((now-shot.t0)/.3,0,1);px=lerp(W/2,shot.x,k);py=lerp(560,shot.y,k);
   if(k>=1&&!res){const inN=shot.x>nx+5&&shot.x<nx+nw-5&&shot.y>ny+5&&shot.y<ny+nh+6;
    // the goalie covers 36 px either side low (pads) and 26 px high (glove, blocker)
    const cover=shot.y>ny+nh*.55?36:26,saved=Math.abs(shot.x-gx)<cover;res=!inN?'WIDE':saved?'SAVE':'GOAL';resT=now;
    if(res==='GOAL'){g++;A.pop(shot.y<ny+nh*.45?'TOP SHELF!':'GOAL!',W/2,140,C.good,42);A.burst(shot.x,shot.y,C.pink,28)}else{A.pop(res,W/2,140,C.bad,38);A.shake(5)}tick()}
   if(res&&now-resT>1){shot=null;res=null;n++;tick();if(n>=N){done(g*20,`${g} of ${N} goals.`);return}}}
  c.fillStyle='#111827';c.beginPath();c.ellipse(px,py,11,5,0,0,7);c.fill();
  c.strokeStyle='#7c2d12';c.lineWidth=6;c.lineCap='round';c.beginPath();c.moveTo(W/2+40,620);c.lineTo(W/2+8,566);c.lineTo(W/2-12,566);c.stroke();
  hint(c,shot?'':'Tap a spot in the net: shoot where the goalie is not',now)},
 down(x,y,A){if(shot)return;if(x<0){x=W/2+90;y=ny+20}const gx=W/2+Math.sin(A.now*(1.2+n*.25))*82;shot={t0:A.now,x:clamp(x,nx-20,nx+nw+20),y:clamp(y,ny-20,ny+nh+20),gx}}};
 return engine(el,G)}

// ------------------------------------------------------------------ Spin Draft: spin a team, draft one of its players, simulate the season
const SPORTS={
 nba:{n:'NBA',slots:[['PG',['PG']],['SG',['SG']],['SF',['SF']],['PF',['PF']],['C',['C']],['G',['PG','SG']],['F',['SF','PF']],['UTIL',null]],games:82,unit:'fantasy points a game'},
 nhl:{n:'NHL',slots:[['C',['C']],['C',['C']],['LW',['LW']],['RW',['RW']],['D',['D']],['D',['D']],['G',['G']],['F',['C','LW','RW']]],games:82,unit:'fantasy points a game'},
 mlb:{n:'MLB',slots:[['C',['C']],['1B',['1B']],['2B',['2B']],['3B',['3B']],['SS',['SS']],['OF',['OF']],['OF',['OF']],['SP',['SP']],['RP',['RP']]],games:162,unit:'projected fantasy points'},
 nfl:{n:'NFL',slots:[['QB',['QB']],['RB',['RB']],['RB',['RB']],['WR',['WR']],['WR',['WR']],['TE',['TE']],['FLEX',['RB','WR','TE']]],games:17,unit:'fantasy points a game'}};
async function spinPool(sport){
 if(sport==='nfl'){if(typeof P==='undefined')return null;const D=await B.data('nfl');const tl=D?D.teams:{};
  const ab2id={};Object.entries(tl).forEach(([id,t])=>{if(t.ab)ab2id[t.ab]=id});
  return {D,players:P.filter(p=>p.fpg!=null&&p.g>=3&&POS.includes(p.p)).map(p=>({id:p.id,n:p.n,tm:p.t,tid:ab2id[p.t]||p.t,el:[p.p],v:+p.fpg,pos:p.p}))}}
 const [F,D]=await Promise.all([B.data(sport+'_fantasy'),B.data(sport)]);if(!F||!D)return null;
 return {D,players:F.players.filter(p=>p.fp!=null&&p.tid&&D.teams[String(p.tid)]).map(p=>({id:String(p.id),n:p.n,tm:p.tm,tid:String(p.tid),el:p.el&&p.el.length?p.el:[p.pos],v:+p.fp,pos:p.pos}))}}
const fits=(p,sl)=>!sl[1]||p.el.some(e=>sl[1].includes(e))||(sl[0]==='UTIL'&&!p.el.includes('G'));
function SPIN(el,done,hud){let alive=true,S=null;
 const pick=sp=>{const Lr=Object.keys(SPORTS);el.innerHTML=`<div class="pq spq"><h3 class="spt">Spin Draft</h3><p class="bmut">Spin for a real team, draft one of its players into an open spot, fill the lineup, then BFS plays out a full season with your team against the real league. The better your season, the more points.</p>
  <div class="spsp">${Lr.map(k=>`<button class="btn" type="button" data-sps="${k}"><svg viewBox="0 0 24 24" aria-hidden="true">${B.ICON[k]}</svg>${SPORTS[k].n}</button>`).join('')}</div></div>`;
  el.querySelectorAll('[data-sps]').forEach(b=>b.onclick=()=>start(b.dataset.sps))};
 const start=async sport=>{el.innerHTML='<div class="pq"><div class="bload">Loading the league…</div></div>';const X=await spinPool(sport);if(!alive)return;if(!X||X.players.length<50){el.innerHTML='<div class="pq"><p>That league\'s player data is not loaded right now. Try another sport.</p></div>';return}
  const cfg=SPORTS[sport],T=Object.keys(X.D.teams).filter(t=>X.players.some(p=>p.tid===t));
  // how good an ordinary starter is at each spot: the mean and spread of the league's top starters there (one per team)
  const ref=cfg.slots.map(sl=>{const L=X.players.filter(p=>fits(p,sl)).map(p=>p.v).sort((a,b)=>b-a).slice(0,T.length);const m=L.reduce((a,b)=>a+b,0)/Math.max(1,L.length);const sd=Math.sqrt(L.reduce((a,b)=>a+(b-m)**2,0)/Math.max(1,L.length))||1;return {m,sd}});
  S={sport,cfg,X,T,ref,slots:cfg.slots.map(()=>null),respins:1,spin:null,team:null,used:new Set()};draw()};
 const lineupZ=()=>{let z=0,v=0;S.slots.forEach((p,i)=>{if(!p)return;z+=(p.v-S.ref[i].m)/S.ref[i].sd;v+=1});return v?z/Math.sqrt(S.cfg.slots.length):0};
 const draw=()=>{if(!alive)return;const open=S.slots.map((p,i)=>p?null:i).filter(x=>x!=null),D=S.X.D;
  hud(`${S.cfg.n} · ${S.cfg.slots.length-open.length}/${S.cfg.slots.length} drafted · ${S.respins} re-spin`);
  const tm=S.team&&D.teams[S.team];const cands=S.team?S.X.players.filter(p=>p.tid===S.team&&!S.used.has(p.id)&&open.some(i=>fits(p,S.cfg.slots[i]))).sort((a,b)=>b.v-a.v).slice(0,8):[];
  el.innerHTML=`<div class="spw"><div class="spreel${S.spinning?' go':''}" id="spreel">${S.spinning?S.T.slice(0,12).map(t=>`<span>${B.logo(D.teams[t].logo,D.teams[t].ab)}</span>`).join(''):tm?`<span class="spland">${B.logo(tm.logo,tm.ab)}<b>${E(tm.n)}</b></span>`:'<span class="sp0">Spin for a team</span>'}</div>
  ${!S.team&&!S.spinning?`<button class="btn spbtn" type="button" id="spgo">Spin</button>`:''}
  ${S.team&&!S.spinning?`<div class="spc">${cands.map(p=>`<button type="button" class="spcand" data-pk="${E(p.id)}"><b>${E(p.n)}</b><small>${E(p.el.join('/'))} · ${p.v.toFixed(1)} ${E(S.cfg.unit)}</small></button>`).join('')||'<p class="bmut">Nobody on this team fits your open spots. Spin again, free.</p>'}</div>
   <div class="pgbtns">${cands.length?(S.respins?`<button class="ghost" type="button" id="spre">Re-spin (${S.respins} left)</button>`:''):`<button class="btn" type="button" id="spfree">Spin again</button>`}</div>`:''}
  <div class="spslots">${S.cfg.slots.map((sl,i)=>{const p=S.slots[i];return `<div class="spslot${p?' full':''}"><i>${E(sl[0])}</i>${p?`<b>${E(p.n)}</b><small>${E(p.tm)} · ${p.v.toFixed(1)}</small>`:'<small class="bmut">open</small>'}</div>`}).join('')}</div>
  ${!open.length?`<div class="pgbtns"><button class="btn" type="button" id="spsim">Play the season</button></div>`:''}</div>`;
  const q=id=>el.querySelector('#'+id);
  if(q('spgo'))q('spgo').onclick=spin;if(q('spfree'))q('spfree').onclick=spin;if(q('spre'))q('spre').onclick=()=>{S.respins--;spin()};if(q('spsim'))q('spsim').onclick=season;
  el.querySelectorAll('[data-pk]').forEach(b=>b.onclick=()=>{const p=S.X.players.find(x=>x.id===b.dataset.pk);
   // into the open spot where he is worth the most above an ordinary starter there
   const best=open.filter(i=>fits(p,S.cfg.slots[i])).sort((a,c)=>((p.v-S.ref[c].m)/S.ref[c].sd)-((p.v-S.ref[a].m)/S.ref[a].sd)||a-c)[0];
   S.slots[best]=p;S.used.add(p.id);S.team=null;draw()})};
 const spin=()=>{S.spinning=true;S.team=null;draw();const left=S.T.filter(t=>S.X.players.some(p=>p.tid===t&&!S.used.has(p.id)));
  setTimeout(()=>{if(!alive)return;S.spinning=false;S.team=left[Math.floor(Math.random()*left.length)];draw();const r=el.querySelector('.spland');if(r)r.classList.add('pop')},1700)};
 const season=()=>{const D=S.X.D,M=D.model,cfg=S.cfg,z=lineupZ();
  // your team's Power: the lineup's strength in standard deviations, on the real league's spread of team Power (capped at 3)
  const Ps=Object.values(D.teams).map(t=>t.P).filter(x=>x!=null),mP=Ps.reduce((a,b)=>a+b,0)/Ps.length,sdP=Math.sqrt(Ps.reduce((a,b)=>a+(b-mP)**2,0)/Ps.length);
  const me=mP+clamp(z,-3,3)*sdP,opp=Object.values(D.teams).filter(t=>t.P!=null);
  let w=0,l=0,i=0;const log=[];const games=cfg.games;
  const win=(o,home)=>1/(1+Math.exp(-(M.s*(me-o.P+(home?M.hfa:-M.hfa))+(M.d||0)*(home?1:-1))));
  el.innerHTML=`<div class="pq"><h3 class="spt">Your ${E(cfg.n)} season</h3><p class="bmut">Lineup strength ${z>=0?'+':''}${z.toFixed(2)} standard deviations against an ordinary starting lineup: BFS Power ${me>=mP?'+':''}${(me-mP).toFixed(cfg.n==='NBA'||cfg.n==='NFL'?1:2)} against the league average.</p>
   <div class="spsim"><b id="sprec">0-0</b><div class="spbar"><i id="spfill"></i></div><small id="splast" class="bmut"></small></div><div id="spend"></div></div>`;
  const step=()=>{if(!alive)return;for(let k=0;k<Math.max(1,Math.round(games/40))&&i<games;k++,i++){const o=opp[Math.floor(Math.random()*opp.length)],home=i%2===0,p=win(o,home),r=Math.random()<p;r?w++:l++;log.push([o,r])}
   const rec=el.querySelector('#sprec');if(rec)rec.textContent=`${w}-${l}`;const f=el.querySelector('#spfill');if(f)f.style.width=(100*i/games)+'%';const lg=log[log.length-1];const lt=el.querySelector('#splast');if(lt&&lg)lt.textContent=`${lg[1]?'Beat':'Lost to'} ${lg[0].n}`;
   if(i<games){setTimeout(step,60);return}
   // the playoffs: three best-of series (one game in the NFL) against the league's best teams
   const top=opp.slice().sort((a,b)=>b.P-a.P),pct=w/games;let rounds=0;const best=cfg.n==='NFL'?1:7;
   if(pct>=.55){for(const o of [top[6],top[2],top[0]].filter(Boolean)){let a=0,b2=0;while(a<Math.ceil(best/2)&&b2<Math.ceil(best/2)){Math.random()<win(o,(a+b2)%2===0)?a++:b2++}if(a>b2)rounds++;else break}}
   const champ=rounds>=3,ptsE=clamp(Math.round(100*(pct-.25)/.55)+(champ?10:0),0,100);
   el.querySelector('#spend').innerHTML=`<p><b>${w}-${l}</b> (${Math.round(pct*100)}% wins). ${pct<.55?'Missed the playoffs.':champ?'<b>Champions!</b> Won all three playoff rounds.':`Won ${rounds} playoff round${rounds===1?'':'s'}.`}</p><div class="pgbtns"><button class="btn" type="button" id="spfin">Collect your points</button></div>`;
   el.querySelector('#spfin').onclick=()=>done(ptsE,`${cfg.n}: ${w}-${l}${champ?', champions':pct>=.55?`, ${rounds} playoff round${rounds===1?'':'s'} won`:''}.`)};
  step()};
 pick();return {stop(){alive=false}}}

window.BFSARC={FT,PK,HR,FG,SO,SPIN};
})();
