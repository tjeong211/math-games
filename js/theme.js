/* Monthly theme: same colours and stickers as the Class Hub. The Class Hub's own themes.js and stickers are used when the Class Hub site can be reached; themes/ and doodles/ here are the backup copies.
   Use from any folder, as plain (not async/defer/module) scripts:
     <script src="https://tjeong211.github.io/class-hub/themes/themes.js"></script>
     <script src="js/theme.js"></script>
   Sets the colour variables on :root and fills #heroPic / #topPic if they are already on the page. */
{
/* Repo root, worked out from this file's address, so tug/ pages find themes/ and doodles/ too. */
const BASE=new URL('..',document.currentScript.src).href;
/* A theme sticker as an <img>, or null if the file name is not a plain .png name. */
window.hubSticker=f=>{
 if(!/^[a-z0-9][a-z0-9-]*\.png$/.test(f||''))return null;
 const im=new Image();im.className='stk';im.alt='';im.dataset.f=f;
 im.onerror=()=>{if(window.HUB_ART&&!im.dataset.local){im.dataset.local=1;im.src=BASE+'doodles/'+f}else im.remove()};
 im.src=(window.HUB_ART||BASE)+'doodles/'+f;
 return im;
};
const hx=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const toHex=a=>'#'+a.map(v=>Math.round(Math.max(0,Math.min(255,v))).toString(16).padStart(2,'0')).join('');
const mixC=(a,b,t)=>{const A=hx(a),B=hx(b);return toHex(A.map((v,i)=>v*(1-t)+B[i]*t))};
const lumC=h=>hx(h).map(v=>v/255).map(c=>c<=.03928?c/12.92:((c+.055)/1.055)**2.4).reduce((s,c,i)=>s+c*[.2126,.7152,.0722][i],0);
const ratio=(a,b)=>{const x=lumC(a),y=lumC(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
const readable=(c,to,bgs,min)=>{for(let t=0;t<=1.0001;t+=.03){const k=mixC(c,to,t);if(bgs.every(b=>ratio(k,b)>=min))return k}return to};
window.applyTheme=()=>{
const PAPER='#FBF5EA';
const ok=h=>/^#[0-9a-f]{6}$/i.test(h||'');
const m=new Date().getMonth()+1;let TH=(typeof THEMES!=='undefined')&&THEMES[m];
if(TH&&Array.isArray(TH.colors)&&TH.colors.length===6&&TH.colors.every(ok)){
 const [c1,c2,c3,c4,c5,c6]=TH.colors,r=document.documentElement.style,set=(k,v)=>r.setProperty(k,v);
 const card=mixC(PAPER,'#ffffff',.6);
 const dBg=mixC('#1b1815',c1,.10),dCard=mixC('#25211d',c1,.13),dSoft=mixC('#1b1815',c1,.22),dWash=mixC('#1b1815',c1,.32);
 set('--bg',`light-dark(${PAPER}, ${dBg})`);
 set('--card',`light-dark(${card}, ${dCard})`);
 set('--soft',`light-dark(${c6}, ${dSoft})`);
 set('--wash',`light-dark(${c5}, ${dWash})`);
 set('--line',`light-dark(${mixC(c3,PAPER,.3)}, ${mixC(c3,dBg,.6)})`);
 set('--mute',`light-dark(${readable('#6b6258','#000000',[c6,c5,PAPER,card],4.6)}, ${readable('#b6ab9e','#ffffff',[dWash,dSoft,dCard],4.6)})`);
 set('--blue',readable(c1,'#000000',['#ffffff'],4.6));
 set('--blue-ink',`light-dark(${readable(c1,'#000000',[c5,c6,PAPER,card],4.6)}, ${readable(c3,'#ffffff',[dWash,dSoft,dCard,dBg],4.6)})`);
 set('--wc',`0 12px 24px -16px light-dark(${mixC(c3,'#000000',.15)}, #000000), 0 3px 0 -1px light-dark(${mixC(c4,PAPER,.45)}, ${mixC(c3,dBg,.82)})`);
 set('--blob1',`light-dark(${c5}c0, ${mixC(c5,dBg,.55)}66)`);
 set('--blob2',`light-dark(${c4}55, ${mixC(c4,dBg,.55)}44)`);
 const put=(id,f)=>{const el=document.getElementById(id),im=el&&hubSticker(f);if(im)el.replaceChildren(im)};
 put('heroPic',TH.scene&&TH.scene[0]);put('topPic',TH.doodles&&TH.doodles[0]);
}
};
/* Tug of War: Team B's colour (--tb) from the month's palette, far in hue from Team A's. */
window.teamColours=()=>{
 const c=typeof THEMES!=='undefined'&&THEMES[new Date().getMonth()+1]?.colors;
 if(!Array.isArray(c)||c.length!==6||!c.every(h=>/^#[0-9a-f]{6}$/i.test(h)))return;
 const hue=h=>{const [r,g,b]=hx(h).map(v=>v/255),mx=Math.max(r,g,b),d=mx-Math.min(r,g,b);
  if(!d)return null;
  return ((mx===r?(g-b)/d:mx===g?(b-r)/d+2:(r-g)/d+4)*60+360)%360};
 const fromHue=h=>{ /* a calm mid colour of that hue */
  const f=n=>{const k=(n+h/30)%12;return .36-.18*Math.max(-1,Math.min(k-3,9-k,1))};
  return toHex([f(0),f(8),f(4)].map(v=>v*255))};
 const h1=hue(c[0]);
 if(h1===null)return;
 const dist=h=>h===null?0:Math.min(Math.abs(h-h1),360-Math.abs(h-h1));
 const best=c.slice(1).reduce((a,b)=>dist(hue(b))>dist(hue(a))?b:a);
 const base=dist(hue(best))>=70?best:fromHue((h1+160)%360);
 const r=document.documentElement.style;
 r.setProperty('--tb',readable(base,'#000000',['#ffffff'],4.6));
 r.setProperty('--tb-ink',`light-dark(${readable(base,'#000000',['#fdf9f2'],4.6)}, ${readable(base,'#ffffff',['#28201e'],4.6)})`);
};
if(typeof THEMES==='undefined'){window.HUB_ART='';document.write(`<script src="${BASE}themes/themes.js"><\/script><script>applyTheme()<\/script>`)}
else{window.HUB_ART='https://tjeong211.github.io/class-hub/';applyTheme()}
}
