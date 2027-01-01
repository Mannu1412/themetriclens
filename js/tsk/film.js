/* Cartoon player: each film is a pure function of time, so the timer can be dragged both ways. */
window.tskFilm=(()=>{
const W=480,H=300,NS='http://www.w3.org/2000/svg';
const I='#072d59',P='#e0156a',HOT='#ff2e7e',SKY='#dbf2fc',L='#b3d8ee',G='#14694f';
const esc=s=>String(s).replace(/[&<>"]/g,c=>'&#'+c.charCodeAt(0)+';');
const ez=u=>u<=0?0:u>=1?1:u*u*(3-2*u),pop=u=>u<=0?0:u>=1?1:1-Math.pow(1-u,3)*Math.cos(u*4);
/* people: 120 tall, feet at y=60 */
const person=o=>{const sk=o.skin,h=o.hair,t=o.top;
 const back={long:`<path d="M-17-38c-3-26 37-26 34 0l3 27h-40z" fill="${h}"/>`,bun:`<circle cx="0" cy="-65" r="9" fill="${h}"/>`}[o.style]||'';
 const front={long:`<path d="M-16-40c0-22 32-22 32 0-6-3-11-7-14-12-4 6-10 10-18 12z" fill="${h}"/>`,bun:`<path d="M-16-40c-1-23 33-23 32 0-4-8-9-11-16-11s-12 3-16 11z" fill="${h}"/>`,short:`<path d="M-17-41c-1-22 35-22 34 0-3-6-6-9-9-10-8 3-17 2-21 0-2 3-3 6-4 10z" fill="${h}"/>`,
  helmet:`<path d="M-19-41c-1-26 39-26 38 0z" fill="${o.cap}"/><path d="M-19-41h38v4h-38z" fill="#fff" opacity=".85"/>`,cap:`<path d="M-15-49c-7-14 5-20 15-19 10-1 22 5 15 19z" fill="#fff" stroke="${L}"/><path d="M-16-51h32v8h-32z" fill="#fff" stroke="${L}"/>`,
  hood:`<path d="M-21-22c-6-46 48-46 42 0-5 6-7 0-9-10-1-13-23-13-24 0-2 10-4 16-9 10z" fill="${t}"/>`}[o.style]||'';
 return `<g class="lg"><path d="M-7 24V54" stroke="${o.leg||I}" stroke-width="9" stroke-linecap="round"/></g><g class="lg r"><path d="M7 24V54" stroke="${o.leg||I}" stroke-width="9" stroke-linecap="round"/></g>
 <g class="bd">${back}<g class="ar"><path d="M-16-12Q-26 2-21 16" stroke="${t}" stroke-width="9" stroke-linecap="round" fill="none"/><circle cx="-21" cy="19" r="5" fill="${sk}"/></g>
 <path d="M-17-10q0-9 9-10h16q9 1 9 10l3 37q-20 6-40 0z" fill="${t}"/>${o.apron?`<path d="M-11-8h22l3 34q-14 4-28 0z" fill="#fff" opacity=".92"/><path d="M-6 6h12v8h-12z" fill="${L}"/>`:''}${o.dup?`<path d="M-10-20q10 9 20 0l7 46-11 1z" fill="${o.dup}"/>`:''}
 <g class="ar r"><path d="M16-12Q26 2 21 16" stroke="${t}" stroke-width="9" stroke-linecap="round" fill="none"/><circle cx="21" cy="19" r="5" fill="${sk}"/></g>
 <path d="M-5-24h10v8q-5 4-10 0z" fill="${sk}"/><ellipse cx="0" cy="-37" rx="14.5" ry="16.5" fill="${sk}"/>${front}
 ${o.style==='hood'?'':`<g class="ey"><circle cx="-5" cy="-37" r="1.9" fill="#20160f"/><circle cx="5.5" cy="-37" r="1.9" fill="#20160f"/></g><path class="m0" d="M-4-28q4 4 8 0" stroke="#7a2e22" stroke-width="1.7" fill="none" stroke-linecap="round"/><ellipse class="m1" cx="0" cy="-27" rx="3.6" ry="3" fill="#7a2e22"/>`}
 ${o.style==='hood'?`<path d="M-9-39h18v5h-18z" fill="#20160f"/>`:''}${o.glass?`<g fill="none" stroke="${I}" stroke-width="1.4"><circle cx="-5" cy="-37" r="4.6"/><circle cx="6" cy="-37" r="4.6"/></g>`:''}${o.bindi?`<circle cx="0" cy="-44" r="1.5" fill="${P}"/>`:''}</g>`};
const PEOPLE={
 meera:{skin:'#c98a5b',hair:'#20160f',style:'bun',top:P,dup:'#ffc2d8',bindi:1},ravi:{skin:'#a96c43',hair:'#20160f',style:'helmet',cap:HOT,top:'#1f6fb0',leg:'#33475f'},
 sana:{skin:'#dfa97c',hair:'#4b2a18',style:'long',top:'#6650b8'},cook:{skin:'#b97a4d',hair:'#20160f',style:'cap',top:'#2f8f72',apron:1,leg:'#33475f'},
 kavita:{skin:'#c98a5b',hair:'#3b3b46',style:'long',top:'#875510',glass:1},you:{skin:'#d29a6a',hair:'#20160f',style:'short',top:'#f2a900'},stranger:{skin:'#8d8d99',hair:'#333',style:'hood',top:'#3c3f52',leg:'#23253a'}};
const box=(w,h,r,f,x='')=>`<rect x="${-w/2}" y="${-h/2}" width="${w}" height="${h}" rx="${r}" fill="${f}" ${x}/>`;
const PROPS={
 phone:()=>box(56,100,11,I)+`<rect x="-23" y="-42" width="46" height="80" rx="4" fill="#fff"/><rect x="-18" y="-36" width="36" height="22" rx="4" fill="#ffc2d8"/><path d="M-18-6h28M-18 2h20" stroke="${L}" stroke-width="5" stroke-linecap="round"/><rect x="-18" y="16" width="36" height="14" rx="7" fill="${HOT}"/>`,
 server:()=>[-28,0,28].map((y,i)=>`<rect x="-40" y="${y-12}" width="80" height="24" rx="5" fill="${I}"/><circle class="bl" data-i="${i}" cx="-27" cy="${y}" r="4" fill="#5fe0ae"/><path d="M-12 ${y}h40" stroke="#5f88b3" stroke-width="4" stroke-linecap="round"/>`).join(''),
 db:()=>`<path d="M-36-32v62c0 18 72 18 72 0v-62z" fill="#2f6b8a"/><path d="M-36-10c0 18 72 18 72 0M-36 11c0 18 72 18 72 0" stroke="#8cc4de" stroke-width="3" fill="none"/><ellipse cx="0" cy="-32" rx="36" ry="13" fill="#8cc4de"/>`,
 bot:()=>`<g class="bd"><path d="M0-44v-12" stroke="#6650b8" stroke-width="4"/><circle cx="0" cy="-58" r="5" fill="${HOT}"/>${`<rect x="-34" y="-44" width="68" height="54" rx="20" fill="#6650b8"/><rect x="-25" y="-34" width="50" height="33" rx="14" fill="#fff"/>`}<g class="ey"><circle cx="-10" cy="-19" r="4.5" fill="${I}"/><circle cx="10" cy="-19" r="4.5" fill="${I}"/></g><path class="m0" d="M-6-9q6 4 12 0" stroke="${I}" stroke-width="2.2" fill="none" stroke-linecap="round"/><ellipse class="m1" cx="0" cy="-8" rx="5" ry="3.4" fill="${I}"/><rect x="-24" y="14" width="48" height="36" rx="14" fill="#8573cf"/><path d="M0 21l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" fill="#fff"/></g>`,
 tiffin:()=>`<path d="M-27 40V-22q0-20 27-20t27 20v62" stroke="${I}" stroke-width="5" fill="none"/>${[-16,4,24].map(y=>`<rect x="-22" y="${y-9}" width="44" height="18" rx="4" fill="#c5dbe8"/><rect x="-22" y="${y-9}" width="9" height="18" rx="4" fill="#fff" opacity=".7"/><rect x="-24" y="${y-10}" width="48" height="4" rx="2" fill="#9dbccd"/>`).join('')}<path d="M-20-26q0-9 20-9t20 9z" fill="#9dbccd"/>`,
 bike:()=>`<g class="wh" data-x="-34"><circle cx="-34" cy="30" r="15" fill="${I}"/><circle cx="-34" cy="30" r="7" fill="#c5dbe8"/><path d="M-34 18v24M-46 30h24" stroke="#c5dbe8" stroke-width="2"/></g><g class="wh" data-x="36"><circle cx="36" cy="30" r="15" fill="${I}"/><circle cx="36" cy="30" r="7" fill="#c5dbe8"/><path d="M36 18v24M24 30h24" stroke="#c5dbe8" stroke-width="2"/></g><path d="M-48 14q4-14 22-14h16l6 14h14l8-34h8l10 40" fill="none" stroke="${P}" stroke-width="9" stroke-linejoin="round" stroke-linecap="round"/><rect x="-52" y="-34" width="36" height="32" rx="5" fill="${HOT}"/><path d="M-46-18h24" stroke="#fff" stroke-width="4"/><g transform="translate(0 -14) scale(.62)">${person({...PEOPLE.ravi})}</g>`,
 sheet:()=>box(84,92,6,'#fff',`stroke="${L}" stroke-width="2"`)+`<rect x="-42" y="-46" width="84" height="17" rx="6" fill="#2f8f72"/><path d="M-42-12h84M-42 5h84M-42 22h84M-14-29v75M14-29v75" stroke="${L}" stroke-width="2"/>`,
 laptop:()=>`<rect x="-46" y="-38" width="92" height="60" rx="6" fill="${I}"/><rect x="-40" y="-32" width="80" height="48" rx="2" fill="#fff"/><path d="M-32-20h34M-32-9h50M-32 2h26" stroke="${HOT}" stroke-width="4" stroke-linecap="round"/><path d="M-58 24h116l-8 10h-100z" fill="#5f88b3"/>`,
 lock:()=>`<path d="M-17-6v-14q0-18 17-18t17 18v14" stroke="${I}" stroke-width="8" fill="none"/><rect x="-28" y="-8" width="56" height="44" rx="9" fill="${HOT}"/><circle cx="0" cy="11" r="6" fill="#fff"/><path d="M0 12v12" stroke="#fff" stroke-width="5" stroke-linecap="round"/>`,
 clock:()=>`<circle r="38" fill="#fff" stroke="${I}" stroke-width="6"/><path d="M0-30v5M0 30v-5M-30 0h5M30 0h-5" stroke="${I}" stroke-width="3"/><g class="hh"><path d="M0 0v-16" stroke="${I}" stroke-width="5" stroke-linecap="round"/></g><g class="hm"><path d="M0 0v-25" stroke="${P}" stroke-width="3.5" stroke-linecap="round"/></g>`,
 bank:()=>`<path d="M-46-14L0-42l46 28z" fill="${I}"/><rect x="-46" y="-14" width="92" height="7" fill="#5f88b3"/>${[-32,-11,11,32].map(x=>`<rect x="${x-5}" y="-5" width="10" height="34" fill="${L}"/>`).join('')}<rect x="-48" y="30" width="96" height="9" rx="2" fill="${I}"/>`,
 chart:()=>box(92,80,7,'#fff',`stroke="${L}" stroke-width="2"`)+`<path d="M-34 28h68" stroke="${I}" stroke-width="3"/>${[[-26,22],[-10,34],[6,28],[22,48]].map(([x,h],i)=>`<rect x="${x-5}" y="${26-h}" width="12" height="${h}" rx="3" fill="${i===3?HOT:'#1f6fb0'}"/>`).join('')}`,
 mail:()=>box(76,52,6,'#fff',`stroke="${I}" stroke-width="4"`)+`<path d="M-36-22L0 6l36-28" stroke="${I}" stroke-width="4" fill="none"/><circle cx="36" cy="-24" r="10" fill="${HOT}"/>`,
 gear:()=>`<g class="sp">${[0,45,90,135].map(a=>`<rect x="-7" y="-38" width="14" height="76" rx="4" fill="${I}" transform="rotate(${a})"/>`).join('')}<circle r="27" fill="${I}"/><circle r="12" fill="${SKY}"/></g>`,
 key:()=>`<circle cx="-22" cy="0" r="17" fill="none" stroke="#f2a900" stroke-width="9"/><path d="M-4 0h44M26 0v14M38 0v11" stroke="#f2a900" stroke-width="9" stroke-linecap="round" fill="none"/>`};
const BG={
 kitchen:`<rect width="480" height="300" fill="#eef8fd"/><g stroke="#d5ecf7" stroke-width="2"><path d="M0 40h480M0 80h480M0 120h480M0 160h480M60 0v200M120 0v200M180 0v200M240 0v200M300 0v200M360 0v200M420 0v200"/></g><path d="M20 62h110M350 62h110" stroke="#9dbccd" stroke-width="7" stroke-linecap="round"/><g fill="#c5dbe8"><rect x="32" y="36" width="20" height="23" rx="4"/><rect x="60" y="30" width="20" height="29" rx="4"/><rect x="90" y="40" width="24" height="19" rx="4"/><rect x="366" y="32" width="22" height="27" rx="4"/><rect x="398" y="38" width="20" height="21" rx="4"/></g><rect y="200" width="480" height="100" fill="#cfe8f4"/><rect y="200" width="480" height="8" fill="#9dbccd"/>`,
 street:`<rect width="480" height="300" fill="#dff3fc"/><circle cx="404" cy="52" r="26" fill="#ffd9a0"/><g fill="#c3e0ef"><rect x="10" y="80" width="70" height="140"/><rect x="92" y="110" width="60" height="110"/><rect x="172" y="64" width="78" height="156"/><rect x="268" y="104" width="64" height="116"/><rect x="346" y="84" width="76" height="136"/><rect x="432" y="116" width="48" height="104"/></g><g fill="#fff" opacity=".8"><path d="M22 96h12v14H22zM48 96h12v14H48zM22 128h12v14H22zM48 128h12v14H48zM186 82h14v16h-14zM216 82h14v16h-14zM186 116h14v16h-14zM216 116h14v16h-14zM360 100h14v14h-14zM388 100h14v14h-14zM360 130h14v14h-14z"/></g><rect y="216" width="480" height="84" fill="#5b7590"/><rect y="212" width="480" height="9" fill="#a9bccb"/><path d="M0 262h480" stroke="#fff" stroke-width="4" stroke-dasharray="26 22"/>`,
 cloud:`<rect width="480" height="300" fill="#e7f5fc"/><g fill="#fff"><path d="M40 92q-24 0-24-20t26-20q6-26 36-22 26-12 40 14 30-2 28 24-2 24-28 24z"/><path d="M328 74q-18 0-18-16t20-16q6-20 28-16 22-8 32 12 24-2 22 18-2 18-22 18z"/></g><path d="M0 236q120-26 240 0t240 0v64H0z" fill="#cfe8f4"/>`,
 office:`<rect width="480" height="300" fill="#f3f9fd"/><rect x="150" y="26" width="180" height="104" rx="8" fill="#cbe9f8"/><path d="M240 26v104M150 78h180" stroke="#fff" stroke-width="6"/><rect x="24" y="40" width="84" height="60" rx="5" fill="#fff" stroke="#c5dbe8" stroke-width="3"/><path d="M36 84l16-14 14 8 24-24" stroke="${HOT}" stroke-width="4" fill="none"/><path d="M396 200v-58M396 160q-26-6-26-32 26 2 26 32zM396 152q26-10 24-38-26 6-24 38z" stroke="#2f8f72" stroke-width="3" fill="#7cc7a8"/><rect y="206" width="480" height="94" fill="#dbeaf3"/><rect y="206" width="480" height="6" fill="#b8d0de"/>`,
 night:`<rect width="480" height="300" fill="#123a66"/><circle cx="398" cy="54" r="24" fill="#ffe9b8"/><g fill="#fff" opacity=".7"><circle cx="60" cy="40" r="2"/><circle cx="130" cy="70" r="2"/><circle cx="210" cy="34" r="2"/><circle cx="300" cy="60" r="2"/><circle cx="340" cy="24" r="2"/></g><g fill="#0b2c52"><rect x="20" y="110" width="70" height="120"/><rect x="110" y="84" width="66" height="146"/><rect x="330" y="96" width="70" height="134"/><rect x="418" y="122" width="50" height="108"/></g><rect y="224" width="480" height="76" fill="#0a2747"/>`,
 plain:`<rect width="480" height="300" fill="#eef8fd"/><path d="M0 240h480v60H0z" fill="#dbf0fa"/>`};
const wrap=(s,n)=>{const o=[''];s.split(' ').forEach(w=>{const l=o[o.length-1];if((l+' '+w).trim().length>n&&l)o.push(w);else o[o.length-1]=(l+' '+w).trim()});return o};
const tw=(s,f)=>{let w=0;for(const c of s)w+=/[ilj.,:;'|!]/.test(c)?.3:/[mwMW₹@]/.test(c)?.88:/[A-Z0-9]/.test(c)?.66:.555;return w*f};
const textBox=(lines,f,o={})=>{const w=Math.max(...lines.map(l=>tw(l,f)))+(o.px??22),h=lines.length*f*1.25+(o.py??13);
 return{w,h,s:`<rect x="${-w/2}" y="${-h/2}" width="${w}" height="${h}" rx="${o.r??10}" fill="${o.fill||'#fff'}" ${o.st?`stroke="${o.st}" stroke-width="2"`:''}/>`+lines.map((l,i)=>`<text x="0" y="${(i-(lines.length-1)/2)*f*1.25+f*.35}" font-size="${f}" font-weight="${o.wt||600}" text-anchor="middle" fill="${o.c||I}">${esc(l)}</text>`).join('')}};
const HT={phone:50,server:42,db:46,bot:62,tiffin:44,bike:52,sheet:48,laptop:40,lock:40,clock:42,bank:44,chart:42,mail:30,gear:40,key:18};
const isP=t=>t in PEOPLE,topOf=(a,s)=>a.ty==='card'?a.h/2:(isP(a.ty)?72:HT[a.ty])*s,botOf=(a,s)=>a.ty==='card'?a.h/2:(isP(a.ty)?60:a.ty==='bot'?52:HT[a.ty])*s;
function compile(d){let t=0;const fr=d.f.map(([cap,dur,cmds])=>{const f={cap,t0:t,dur,ev:[]};const n=cmds.filter(c=>c[0]==='~').length;let at=.15,k=0;const L=n?(dur-1.1)/n:0;
  cmds.forEach(c=>{if(c[0]==='~'){at=Math.max(at,.15+.1*k);f.ev.push({c,at,len:Math.min(L,2.2)*.92});at+=L}else f.ev.push({c,at:at+(c[0]==='+'?.1*k++:0)})});t+=dur;return f});return{fr,len:t}}
let soundOn=true;try{soundOn=localStorage.getItem('tml-voice')!=='off'}catch(e){}
function mount(el,d){
 const {fr,len}=compile(d);const still=matchMedia('(prefers-reduced-motion:reduce)').matches;
 const mm=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
 const ticks=fr.slice(1).map(f=>`<i style="left:${f.t0/len*100}%"></i>`).join('');
 el.innerHTML=`<figure class="tf"><div class="tf-stage"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(d.t)}"><g class="bg"></g><g class="as"></g><g class="fx"></g></svg><button type="button" class="tf-big" aria-label="Play: ${esc(d.t)}"><span><svg viewBox="0 0 24 24"><path d="M7 4l14 8-14 8z" fill="currentColor"/></svg></span><b>${esc(d.t)}</b><small>${mm(len)}</small></button></div><figcaption class="tf-cap"></figcaption>
 <div class="tf-bar"><button type="button" class="tf-play" aria-label="Play"></button><div class="tf-seek"><div class="tf-tk">${ticks}</div><input type="range" min="0" max="${len.toFixed(2)}" step="0.05" value="0" aria-label="Move through the video"></div><span class="tf-time"></span>${d.v?'<button type="button" class="tf-snd"></button>':''}<button type="button" class="tf-spd" aria-label="Playback speed">1x</button><button type="button" class="tf-full" aria-label="Full screen"><svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" stroke-width="2.2"/></svg></button></div></figure>`;
 const q=s=>el.querySelector(s),fig=q('.tf'),as=q('.as'),fx=q('.fx'),bgG=q('.bg'),cap=q('.tf-cap'),R=q('input'),tm=q('.tf-time'),bp=q('.tf-play'),big=q('.tf-big');
 const nodes={};let curBg='',curCap=-1,t=0,playing=false,last=0,spd=1,raf=0;
 /* the voice. While it plays, its clock moves the picture. If it's off, late or missing, the picture runs on its own clock and the captions tell the story */
 let au=null,wait=0;const sb=q('.tf-snd');
 const snd=()=>!!d.v&&soundOn;
 const auOn=()=>{if(!snd())return;if(!au){au=new Audio(d.v);au.preload='auto'}au.playbackRate=spd;if(Math.abs(au.currentTime-t)>.12)au.currentTime=t;wait=0;const p=au.play();if(p)p.catch(()=>{wait=9})},auOff=()=>{if(au)au.pause()};
 const step=dt=>{if(!snd()||!au||au.error||au.ended)return t+dt*spd;
  if(!au.paused&&!au.seeking&&au.readyState>2){if(wait>=2.5&&Math.abs(au.currentTime-t)>.3){au.currentTime=t;wait=0;return t}wait=0;return Math.max(t,au.currentTime)}
  wait+=dt;return wait<2.5?t:t+dt*spd};
 const sic=()=>{if(!sb)return;sb.setAttribute('aria-label',soundOn?'Turn the voice off':'Turn the voice on');sb.innerHTML=`<svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.5L12 18.5V5.5L7.5 9.5z" fill="currentColor"/><path d="${soundOn?'M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11':'M16 9.5l5 5M21 9.5l-5 5'}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`};
 if(sb){sic();sb.onclick=()=>{soundOn=!soundOn;try{soundOn?localStorage.removeItem('tml-voice'):localStorage.setItem('tml-voice','off')}catch(e){}document.dispatchEvent(new Event('tf-sound'))}}
 document.addEventListener('tf-sound',()=>{sic();if(playing)soundOn?auOn():auOff()});
 const node=a=>{const k=a.id+'|'+a.ty+'|'+(a.ty==='card'?a.lb:'');let n=nodes[a.id];if(n&&n.k===k)return n;if(n)n.g.remove();
  const g=document.createElementNS(NS,'g'),m={k,g};if(a.ty==='card'){const b=textBox(a.lb.split('/').map(x=>x.trim()),18.5,{st:I,py:18,px:32,r:12});m.h=b.h;m.w=b.w;g.innerHTML='<g class="in">'+b.s+'</g>'}else g.innerHTML='<g class="in">'+(isP(a.ty)?person(PEOPLE[a.ty]):PROPS[a.ty]())+'</g><g class="lb"></g><g class="mk"></g>';if(a.ty==='card')g.innerHTML+='<g class="lb"></g><g class="mk"></g>';
  as.append(g);['in','lb','mk','ey','bd','m0','m1'].forEach(c=>m[c]=g.querySelector('.'+c));m.lg=[...g.querySelectorAll('.lg')];m.ar=[...g.querySelectorAll('.ar')];m.wh=[...g.querySelectorAll('.wh')];m.bl=[...g.querySelectorAll('.bl')];m.sp=g.querySelector('.sp');m.hh=g.querySelector('.hh');m.hm=g.querySelector('.hm');nodes[a.id]=m;return m};
 function render(tt){t=Math.max(0,Math.min(len,tt));let ci=fr.findIndex(f=>t<f.t0+f.dur);if(ci<0)ci=fr.length-1;
  const A={};let bg=d.bg,out='';
  for(let j=0;j<=ci;j++){const f=fr[j],now=j===ci,u=now?t-f.t0:1e9;
   for(const{c,at,len:pl}of f.ev){const v=u-at;if(v<0&&c[0]!=='bg')continue;const a=A[c[1]];if(!a&&!'+bigbg'.includes(c[0]))continue;
    if(c[0]==='+')A[c[1]]={id:c[1],ty:c[2],lb:c[3],x:c[4]*W/100,y:c[5]*H/100,s:c[6]*(isP(c[2])||c[2]==='bot'||c[2]==='bike'?1.22:c[2]==='card'?1:1.12),o:now?ez(v/.45):1,p:now?pop(v/.55):1,z:Object.keys(A).length};
    else if(c[0]==='-'){if(!now||v>.45)delete A[c[1]];else a.o=1-ez(v/.45)}
    else if(c[0]==='>'){const D=Math.min(1.5,f.dur*.5),k=now?ez(v/D):1,x=c[2]*W/100,y=c[3]*H/100;a.mv=now&&v<D?Math.sign(x-a.x)||1:0;a.x+=(x-a.x)*k;a.y+=(y-a.y)*k}
    else if(c[0]==='#')a.lb=c[2];else if(c[0]==='bad'||c[0]==='ok'){a.mk=c[0];a.mt=now?v:9}else if(c[0]==='clr')a.mk='';
    else if(c[0]==='bg')bg=c[1];
    else if(now&&c[0]==='say'){a.say=c[2];a.st=v}
    else if(now&&c[0]==='~'){if(v<=pl+.25){const b=A[c[2]];if(!b)continue;const k=ez(v/pl);const x0=a.x,y0=a.y,x1=b.x,y1=b.y,x=x0+(x1-x0)*k,y=y0+(y1-y0)*k-Math.sin(Math.PI*k)*26,o=Math.min(1,v/.2)*(v>pl?Math.max(0,1-(v-pl)/.25):1);
      const tb=textBox(wrap(c[3],22),14.5,{fill:c[4]?P:I,c:'#fff',r:9,px:20,py:11});out+=`<path d="M${x0} ${y0}Q${(x0+x1)/2} ${(y0+y1)/2-52} ${x1} ${y1}" fill="none" stroke="${c[4]?P:I}" stroke-width="2.5" stroke-dasharray="3 7" opacity="${.45*o}" stroke-linecap="round"/><g transform="translate(${Math.max(tb.w/2+4,Math.min(W-tb.w/2-4,x))} ${Math.max(tb.h/2+4,y)})" opacity="${o}">${tb.s}</g>`}}
    else if(now&&c[0]==='big'){const ls=c[1].split('/').map(x=>x.trim());const fs=Math.min(44,430/Math.max(...ls.map(l=>tw(l,1))));const b=textBox(ls,fs,{fill:'#fff',st:HOT,r:18,px:40,py:24,wt:700});out+=`<rect width="${W}" height="${H}" fill="#fff" opacity="${.7*ez(v/.4)}"/><g transform="translate(${W/2} ${H*.42}) scale(${pop(v/.5)})" class="tf-bigt">${b.s}</g>`}}}
  if(bg!==curBg){bgG.innerHTML=BG[bg]||BG.plain;curBg=bg}
  for(const id in nodes)if(!A[id])nodes[id].g.style.display='none';
  const T=still?0:t;
  Object.values(A).forEach((a,ix)=>{const n=node(a);a.h=n.h;n.g.style.display='';if(a.ty==='card')a.x=Math.max(n.w/2+5,Math.min(W-n.w/2-(a.mk?15:5),a.x));const sp=a.say&&a.st<Math.min(3.2,a.say.length*.065);
   const bob=isP(a.ty)||a.ty==='bot'?Math.sin(T*2.2+ix)*1.3:0;const sh=a.mk==='bad'&&a.mt<.5&&!still?Math.sin(a.mt*50)*4:0;
   n.g.setAttribute('transform',`translate(${(a.x+sh).toFixed(1)} ${a.y.toFixed(1)})`);n.g.setAttribute('opacity',a.o.toFixed(2));
   const flip=a.ty==='bike'&&a.mv<0?-1:1;n.in.setAttribute('transform',`scale(${(a.s*(a.p??1)*flip).toFixed(3)} ${(a.s*(a.p??1)).toFixed(3)})`);
   if(n.bd)n.bd.setAttribute('transform',`translate(0 ${bob.toFixed(1)})`);
   if(n.ey){const bl=(T+ix*.7)%3.4<.13;n.ey.setAttribute('transform',a.ty==='bot'?(bl?'translate(0 -17) scale(1 .1)':''):(bl?'translate(0 -33.3) scale(1 .1)':''));const op=sp&&Math.sin(T*17)>-.1;n.m0.style.display=op?'none':'';n.m1.style.display=op?'':'none'}
   if(n.lg.length){const w=a.mv?Math.sin(T*11)*24:0;n.lg[0].setAttribute('transform',`rotate(${w.toFixed(1)} -7 24)`);n.lg[1].setAttribute('transform',`rotate(${(-w).toFixed(1)} 7 24)`);const r=sp?-58+Math.sin(T*6)*16:a.mv?w:0;n.ar[1].setAttribute('transform',`rotate(${r.toFixed(1)} 16 -12)`);n.ar[0].setAttribute('transform',`rotate(${a.mv?(-w).toFixed(1):0} -16 -12)`)}
   n.wh.forEach(w=>{const x=+w.dataset.x;w.setAttribute('transform',`rotate(${a.mv?(T*500)%360:0} ${x} 30)`)});n.bl.forEach(b=>b.setAttribute('fill',a.mk==='bad'?P:Math.sin(T*5+b.dataset.i*2)>0?'#5fe0ae':'#2f6b5a'));
   if(n.sp)n.sp.setAttribute('transform',`rotate(${(T*40)%360})`);if(n.hm){n.hm.setAttribute('transform',`rotate(${(T*120)%360})`);n.hh.setAttribute('transform',`rotate(${(T*10+40)%360})`)}
   const lb=a.ty==='card'?'':a.lb;if(n.lbt!==lb){n.lbt=lb;const q=lb?textBox(wrap(lb,18),14.5,{r:9,px:16,py:7}):{s:'',w:0};n.lb.innerHTML=q.s;n.lw=q.w}
   if(lb){const b=wrap(lb,18).length;n.lb.setAttribute('transform',`translate(${Math.max(n.lw/2+4-a.x,Math.min(W-n.lw/2-4-a.x,0))} ${Math.min(H-a.y-b*9-6,botOf(a,a.s)+8+b*9)})`)}
   const mk=a.mk||'';if(n.mkt!==mk){n.mkt=mk;n.mk.innerHTML=mk?`<circle r="14" fill="${mk==='ok'?G:P}" stroke="#fff" stroke-width="3"/><path d="${mk==='ok'?'M-6 0l4 5 8-9':'M-5-5L5 5M5-5L-5 5'}" stroke="#fff" stroke-width="3.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`:''}
   if(mk){const w=a.ty==='card'?n.w/2:(isP(a.ty)?22:38)*a.s;n.mk.setAttribute('transform',`translate(${w} ${-topOf(a,a.s)+10}) scale(${pop(a.mt/.4)})`)}
   if(a.say){const ls=wrap(a.say,24),shown=Math.ceil(a.st*30);const b=textBox(ls,15.5,{st:I,py:15,px:24,wt:500});let x=Math.max(b.w/2+6,Math.min(W-b.w/2-6,a.x)),y=Math.max(b.h/2+6,a.y-topOf(a,a.s)-b.h/2-13);const by=y+b.h/2;let left=shown;
     const s=b.s.replace(/>([^<]*)<\/text>/g,(m,x)=>{const raw=x.replace(/&#(\d+);/g,(m,n)=>String.fromCharCode(n));const k=raw.slice(0,Math.max(0,left));left-=raw.length;return'>'+esc(k)+'</text>'});
     const tx=Math.max(x-b.w/2+16,Math.min(x+b.w/2-16,a.x));out+=`<g opacity="${ez(a.st/.2)}"><g transform="translate(${x} ${y})">${s}</g><path d="M${tx-7} ${by-1.5}l7 11 7-11" fill="#fff" stroke="${I}" stroke-width="2" stroke-linejoin="round"/><path d="M${tx-7} ${by-2}h14" stroke="#fff" stroke-width="3"/></g>`}
  });
  fx.innerHTML=out;if(ci!==curCap){curCap=ci;cap.textContent=fr[ci].cap}
  R.value=t;R.style.setProperty('--p',t/len*100+'%');R.setAttribute('aria-valuetext',mm(t)+' of '+mm(len));tm.textContent=mm(t)+' / '+mm(len)}
 const ic=()=>{bp.innerHTML=`<svg viewBox="0 0 24 24">${playing?'<path d="M7 5h4v14H7zM14 5h4v14h-4z" fill="currentColor"/>':t>=len-.05?'<path d="M12 5a7 7 0 1 1-6.7 5M12 1v8l-5-4z" fill="none" stroke="currentColor" stroke-width="2.2"/>':'<path d="M7 4l14 8-14 8z" fill="currentColor"/>'}</svg>`;bp.setAttribute('aria-label',playing?'Pause':t>=len-.05?'Play again':'Play')};
 const loop=n=>{if(!playing)return;if(!el.isConnected){playing=false;auOff();return}const dt=Math.min(.1,(n-last)/1000);if(n-last>=30){last=n;render(step(dt));if(t>=len){playing=false;auOff();ic();fig.classList.add('seen');d.onend&&d.onend();return}}raf=requestAnimationFrame(loop)};
 const play=()=>{big.hidden=true;if(t>=len-.05)render(0);playing=true;last=performance.now();ic();auOn();cancelAnimationFrame(raf);raf=requestAnimationFrame(loop);document.dispatchEvent(new CustomEvent('tf-play',{detail:el}))},pause=()=>{playing=false;auOff();cancelAnimationFrame(raf);ic()};
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing)pause()});
 document.addEventListener('tf-play',e=>{if(e.detail!==el&&playing)pause()});
 big.onclick=()=>{play();bp.focus({preventScroll:true})};bp.onclick=()=>playing?pause():play();q('.tf-stage').addEventListener('click',e=>{if(!big.hidden||e.target.closest('button'))return;playing?pause():play()});
 let was=false,drag=false;const down=()=>{if(!drag){drag=true;was=playing;pause()}},up=()=>{if(drag){drag=false;if(was&&t<len-.05)play();else ic()}};
 R.addEventListener('pointerdown',down);R.addEventListener('input',()=>{if(!drag&&playing){was=true;pause();drag=true}big.hidden=true;render(+R.value);ic()});R.addEventListener('change',up);R.addEventListener('pointerup',up);R.addEventListener('pointercancel',up);
 q('.tf-spd').onclick=e=>{spd=spd===1?1.5:spd===1.5?.75:1;if(au)au.playbackRate=spd;e.currentTarget.textContent=(spd===1.5?'1.5':spd)+'x'};
 const fb=q('.tf-full');if(!fig.requestFullscreen)fb.hidden=true;else fb.onclick=()=>{if(document.fullscreenElement)document.exitFullscreen();else fig.requestFullscreen().then(()=>screen.orientation?.lock?.('landscape').catch(()=>{})).catch(()=>{})};
 render(Math.min(len,fr[0].dur*.8));cap.textContent=fr[0].cap;t=0;R.value=0;R.style.setProperty('--p','0%');tm.textContent='0:00 / '+mm(len);ic();
 return{seek:render,play,pause,len,get voice(){return au},get t(){return t},get playing(){return playing}}}
return{mount}})();
