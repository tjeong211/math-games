/* esc() and pic(), shared by Jeopardy and Tug of War. Plain script: <script src="js/pic.js">. Styles: css/pic.css. */
{
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
/* Rough width of a label in the 24px picture font, to keep labels apart and inside the picture. */
const tw=t=>[...String(t)].reduce((w,c)=>w+(/[ .,:'\/1ilI]/.test(c)?8:/[frt]/.test(c)?11:/[%mwMW]/.test(c)?21:15),0);
/* Draws a question picture from data/pictures.js as SVG/HTML. */
function pic(s){
  if(!s)return'';
  if(s.t==='objs')return`<div class="objs">${s.r.map(r=>{let h='';for(let k=1;k<r.length;k+=2)h+=`<i>${r[k]}</i>`.repeat(r[k+1])+(k+2<r.length?'<b></b>':'');return`<div>${esc(r[0])}</div><span>${h}</span>`}).join('')}</div>`;
  if(s.t==='table')return`<table class="rtab">${s.r.map(r=>`<tr>${r[0]!==''?`<th>${esc(r[0])}</th>`:''}${r.slice(1).map(v=>`<td${v==='?'?' class="qm"':''}>${esc(String(v))}</td>`).join('')}</tr>`).join('')}</table>`;
  if(s.t==='tape'){let h='';s.r.forEach((r,k)=>{const tx=r[2]||[];h+=`<div style="grid-row:${k+1};grid-column:1">${esc(r[0])}</div><div class="bx r${k%3}" style="grid-row:${k+1};grid-column:2">${Array.from({length:r[1]},(_,j)=>`<i>${esc(tx[j]||'')}</i>`).join('')}${r[3]?`<b style="margin-left:12px;align-self:center">${esc(r[3])}</b>`:''}</div>`});
    if(s.tot)h+=`<div class="tot" style="--n:${s.r.length}"><span></span><b>total ${esc(s.tot)}</b></div>`;if(s.note)h+=`<div class="note">${esc(s.note)}</div>`;const len=f=>Math.max(0,...s.r.map(r=>String(f(r)??'').length));
    return`<div class="tape" style="--m:${Math.max(1,...s.r.map(r=>r[1]))};--x:${len(r=>r[0])+len(r=>r[3])+(s.tot?String(s.tot).length+8:0)}">${h}</div>`}
  if(s.t==='hgrid'){let g='';for(let k=0;k<100;k++){const x=(k%10)*26,y=Math.floor(k/10)*26;g+=`<rect class="sh ${k<s.n?'f1':'f9'}" style="stroke-width:1.5" x="${x+2}" y="${y+2}" width="26" height="26"/>`}
    return`<svg viewBox="0 0 264 264" width="264" role="img" aria-label="hundred grid">${g}<rect class="sh f0" x="2" y="2" width="260" height="260"/></svg>`}
  if(s.t==='fbar'){const w=s.w,ww=Math.min(560/w,180),p=s.p,cw=ww/p,H=56;let g='',k=0,cls=['f1','f2','f3'];const run=[];(s.s||[]).forEach((n,j)=>{for(let q=0;q<n;q++)run.push(cls[j%3])});
    for(let a=0;a<w;a++){for(let b=0;b<p;b++){g+=`<rect class="sh ${run[k]||'f9'}" style="stroke-width:1.5" x="${4+a*ww+b*cw}" y="4" width="${cw}" height="${H}"/>`;k++}g+=`<rect class="sh f0" x="${4+a*ww}" y="4" width="${ww}" height="${H}"/>`}
    if(s.l)g+=`<text x="${4+w*ww/2}" y="${H+36}" text-anchor="middle">${esc(s.l)}</text>`;
    return`<svg viewBox="0 0 ${w*ww+8} ${H+(s.l?48:10)}" width="${w*ww+8}" role="img" aria-label="fraction bar">${g}</svg>`}
  if(s.t==='bars'){const mx=Math.max(...s.r.map(r=>r[1])),BW=420,L=Math.max(150,...s.r.map(r=>tw(r[0])+14)),len=v=>Math.max(8,v/mx*BW);
    const W=Math.max(L+BW+130,...s.r.map(r=>L+len(r[1])+14+tw(r[2])));let g='';s.r.forEach((r,k)=>{const y=6+k*62,w=len(r[1]);
      g+=`<text x="${L-12}" y="${y+33}" text-anchor="end">${esc(r[0])}</text><rect class="sh ${k%2?'f2':'f1'}" x="${L}" y="${y}" width="${w}" height="46" rx="6"/><text x="${L+w+10}" y="${y+33}">${esc(r[2])}</text>`});
    return`<svg viewBox="0 0 ${W} ${s.r.length*62+8}" width="${W}" role="img" aria-label="bar comparison">${g}</svg>`}
  if(s.t==='dnl'){const L=s.st?Math.max(130,tw(s.a)+30,tw(s.b)+30):130,W=480,mx=s.m,X=v=>L+v/mx*W;
    /* s.st (Tug of War): labels stay over their tick. One that would hit its neighbour goes a step further from the line; if that step is taken too, it slides right.
       Without it (data/pictures.js): close labels just slide right. */
    const place=i=>{const end=[-1e9,-1e9];let la=-99;return s.p.map(p=>{const x=X(p[0]),w=p[i]==='?'?18:tw(p[i]);if(!s.st){la=Math.max(x,la+50);return{x:la,k:0,end:0}}let k=x-w/2>=end[0]+8?0:x-w/2>=end[1]+8?1:-1,cx=x;
      if(k<0){k=end[0]<=end[1]?0:1;cx=end[k]+8+w/2}end[k]=cx+w/2;return{x:cx,k,end:cx+w/2}})};
    const A=place(1),B=place(2),STEP=30,up=A.some(q=>q.k)?STEP:0,down=B.some(q=>q.k)?STEP:0,y1=60+up,y2=130+up,VW=Math.max(L+W+60,...[...A,...B].map(q=>Math.ceil(q.end)+4)),VH=185+up+down;
    let g=`<text x="${L-16}" y="${y1+8}" text-anchor="end">${esc(s.a)}</text><text x="${L-16}" y="${y2+8}" text-anchor="end">${esc(s.b)}</text>`;
    g+=`<line class="sh" x1="${L}" y1="${y1}" x2="${L+W+20}" y2="${y1}"/><line class="sh" x1="${L}" y1="${y2}" x2="${L+W+20}" y2="${y2}"/>`;
    s.p.forEach(([v,a,b],i)=>{const x=X(v);g+=`<line class="sh" x1="${x}" y1="${y1-10}" x2="${x}" y2="${y1+10}"/><line class="sh" x1="${x}" y1="${y2-10}" x2="${x}" y2="${y2+10}"/><line class="ds" x1="${x}" y1="${y1+12}" x2="${x}" y2="${y2-12}"/>`;
      g+=`<text x="${A[i].x}" y="${y1-20-A[i].k*STEP}" text-anchor="middle"${a==='?'?' class="qm"':''}>${esc(a)}</text><text x="${B[i].x}" y="${y2+40+B[i].k*STEP}" text-anchor="middle"${b==='?'?' class="qm"':''}>${esc(b)}</text>`});
    return`<svg viewBox="0 0 ${VW} ${VH}" width="${VW}" role="img" aria-label="double number line">${g}</svg>`}
  const all=[];s.s.forEach(([p])=>all.push(...p));(s.d||[]).forEach(p=>all.push(...p));
  let x0=Math.min(...all.map(p=>p[0])),x1=Math.max(...all.map(p=>p[0])),y0=Math.min(...all.map(p=>p[1])),y1=Math.max(...all.map(p=>p[1]));
  if(s.g){x0=Math.floor(x0)-1;x1=Math.ceil(x1)+1;y0=Math.floor(y0)-1;y1=Math.ceil(y1)+1}
  const W=x1-x0||1,H=y1-y0||1,k=Math.min(560/W,280/H,s.g?46:1e9),pad=s.g?0:60,pw=W*k+2*pad,ph=H*k+2*pad;
  const X=x=>(pad+(x-x0)*k).toFixed(1),Y=y=>(pad+(y1-y)*k).toFixed(1),pts=p=>p.map(q=>X(q[0])+','+Y(q[1])).join(' ');
  let g='';
  if(s.g){for(let x=x0;x<=x1;x++)g+=`<line class="gr" x1="${X(x)}" y1="${Y(y0)}" x2="${X(x)}" y2="${Y(y1)}"/>`;for(let y=y0;y<=y1;y++)g+=`<line class="gr" x1="${X(x0)}" y1="${Y(y)}" x2="${X(x1)}" y2="${Y(y)}"/>`}
  s.s.forEach(([p,f])=>g+=`<polygon class="sh f${f}" points="${pts(p)}"/>`);
  (s.d||[]).forEach(p=>g+=`<polyline class="ds" points="${pts(p)}"/>`);
  (s.r||[]).forEach(([x,y,a,b])=>{const px=+X(x),py=+Y(y),m=14;g+=`<polyline class="ra" points="${px+a*m},${py} ${px+a*m},${py-b*m} ${px},${py-b*m}"/>`});
  (s.l||[]).forEach(([x,y,t,d])=>{let px=+X(x),py=+Y(y),a='middle';if(d==='b')py+=30;else if(d==='t')py-=12;else if(d==='l'){px-=10;a='end';py+=7}else if(d==='r'){px+=10;a='start';py+=7}else py+=7;
    g+=`<text x="${px}" y="${py}" text-anchor="${a}">${esc(t)}</text>`});
  return`<svg viewBox="0 0 ${pw.toFixed(0)} ${ph.toFixed(0)}" width="${pw.toFixed(0)}" role="img" aria-label="picture for the question">${g}</svg>`;
}
window.esc=esc;window.pic=pic;
}
