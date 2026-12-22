/* Prova font — CUSTOM: un font dalle foto di lettere scritte a mano.
   Foto → raddrizzata (4 angoli) → bianco e nero → forme → lettere assegnate → contorni → TTF.
   Tutto nel browser: progetti in IndexedDB, ZIP con font, foto e progetto. */
(()=>{
'use strict';
const {$,esc,notice,S,save}=PF;
const fonts=PF.fonts;

/* Modello ordinato dei caratteri */
const CHARS=[...'ABCDEFGHIJKLMNOPQRSTUVWXYZ',...'abcdefghijklmnopqrstuvwxyz',...'0123456789',...'.,;:!?\'"()-–&@#%€/*+=',...'ÀÈÉÌÒÙàèéìòù'];
const DESC=new Set([...'gjpqyQ,;ç']);
const FLOAT=new Set([...'\'"*-–=+~°^']);
const CAPS=new Set([...'ABCDEFGHIKLMNOPRSTUVWXYZ0123456789']);
const XH=new Set([...'acemnorsuvwxz']);

/* ---------- Stato ---------- */
const uid=p=>p+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const defP=()=>({id:uid('p'),name:'Mio font',sources:[],glyphs:{},
  set:{thr:150,light:true,clean:12,bold:0,merge:10,simp:1.2,side:50,space:280},
  cur:0,sel:'A',addVar:false,tab:'src',mode:'fix',
  prev:{text:'Il mio font scritto a mano',mode:'r'},
  comp:{w:1600,h:600,cur:0,color:'#000000',bg:'w',mode:'r',cells:[{text:'Scritto a mano',size:180,x:800,y:300,rot:0,align:'c',dir:'h',lh:1.2,ls:0}]}});
let P=defP();
const RT=new Map();   // id sorgente → {base, img, gray, proc, key}
const VS={};          // variante mostrata per carattere
let projects=[];      // {id,name,updated}
const FACES=new Map();

/* ---------- IndexedDB ---------- */
const DB=new Promise((res,rej)=>{const r=indexedDB.open('provafont-custom',1);r.onupgradeneeded=()=>r.result.createObjectStore('p',{keyPath:'id'});r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
const tx=(mode,fn)=>DB.then(db=>new Promise(res=>{const t=db.transaction('p',mode),st=t.objectStore('p');const q=fn(st);t.oncomplete=()=>res(q&&q.result);t.onerror=()=>res(null)}));
const dbAll=()=>tx('readonly',s=>s.getAll()).then(r=>r||[]);
const dbPut=o=>tx('readwrite',s=>s.put(o));
const dbDel=id=>tx('readwrite',s=>s.delete(id));

/* ---------- Immagini sorgente ---------- */
const mk=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
async function blobToCanvas(blob,max){
  const bm=await createImageBitmap(blob);const k=Math.min(1,(max||3000)/Math.max(bm.width,bm.height));
  const c=mk(Math.round(bm.width*k),Math.round(bm.height*k));c.getContext('2d').drawImage(bm,0,0,c.width,c.height);bm.close&&bm.close();return c;
}
function rotated(base,rot){
  if(!rot)return base;const q=rot%2,c=mk(q?base.height:base.width,q?base.width:base.height),x=c.getContext('2d');
  x.translate(c.width/2,c.height/2);x.rotate(rot*Math.PI/2);x.drawImage(base,-base.width/2,-base.height/2);return c;
}
async function rt(s){
  let r=RT.get(s.id);if(!r){r={};RT.set(s.id,r)}
  if(!r.base){if(!r.bp)r.bp=blobToCanvas(s.blob);r.base=await r.bp}
  if(!r.img||r.rot!==s.rot){r.img=rotated(r.base,s.rot||0);r.rot=s.rot||0;r.gray=null;r.proc=null}
  return r;
}
const srcById=id=>P.sources.find(s=>s.id===id);
const curSrc=()=>P.sources[P.cur];

/* Raddrizzamento: quadrilatero (alto sx, alto dx, basso dx, basso sx) → rettangolo */
function quadSize(s,r){
  const W0=r.img.width,H0=r.img.height,q=s.corners.map(([x,y])=>[x*W0,y*H0]),d=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  let W=Math.max(d(q[0],q[1]),d(q[3],q[2])),H=Math.max(d(q[0],q[3]),d(q[1],q[2]));const k=Math.min(1,2400/Math.max(W,H,1));
  return{q,W:Math.max(8,Math.round(W*k)),H:Math.max(8,Math.round(H*k))};
}
function homog(q){
  const[[x0,y0],[x1,y1],[x2,y2],[x3,y3]]=q,dx1=x1-x2,dx2=x3-x2,dx3=x0-x1+x2-x3,dy1=y1-y2,dy2=y3-y2,dy3=y0-y1+y2-y3;
  let g=0,h=0;const den=dx1*dy2-dx2*dy1;
  if((Math.abs(dx3)>1e-9||Math.abs(dy3)>1e-9)&&Math.abs(den)>1e-9){g=(dx3*dy2-dx2*dy3)/den;h=(dx1*dy3-dx3*dy1)/den}
  return{a:x1-x0+g*x1,b:x3-x0+h*x3,c:x0,d:y1-y0+g*y1,e:y3-y0+h*y3,f:y0,g,h};
}
function warp(s,r){
  const im=r.img,W0=im.width,H0=im.height;
  if(!r.gray){const d=im.getContext('2d',{willReadFrequently:true}).getImageData(0,0,W0,H0).data,g=new Uint8Array(W0*H0);
    for(let i=0,j=0;i<g.length;i++,j+=4)g[i]=(d[j]*77+d[j+1]*151+d[j+2]*28)>>8;r.gray=g}
  const{q,W,H}=quadSize(s,r),M=homog(q),G=r.gray,out=new Uint8Array(W*H);
  for(let v=0;v<H;v++){const t=(v+.5)/H;for(let u=0;u<W;u++){const sx=(u+.5)/W,den=M.g*sx+M.h*t+1;
    let x=(M.a*sx+M.b*t+M.c)/den-.5,y=(M.d*sx+M.e*t+M.f)/den-.5;
    if(x<0)x=0;else if(x>W0-1.001)x=W0-1.001;if(y<0)y=0;else if(y>H0-1.001)y=H0-1.001;
    const xi=x|0,yi=y|0,fx=x-xi,fy=y-yi,i=yi*W0+xi;
    out[v*W+u]=(G[i]*(1-fx)+G[i+1]*fx)*(1-fy)+(G[i+W0]*(1-fx)+G[i+W0+1]*fx)*fy;}}
  return{W,H,g:out};
}
/* Pulizia: luce uniformata (fondo stimato a blocchi), soglia, spessore, puntini tolti, forme unite */
function clean(w){
  const{W,H,g}=w,st=P.set,n=new Uint8Array(W*H);
  if(st.light){
    const B=32,bw=Math.ceil(W/B),bh=Math.ceil(H/B);let m=new Float32Array(bw*bh);
    for(let y=0;y<H;y++){const r=(y/B|0)*bw;for(let x=0;x<W;x++){const v=g[y*W+x],i=r+(x/B|0);if(v>m[i])m[i]=v}}
    for(let p=0;p<2;p++){const o=new Float32Array(m.length);for(let y=0;y<bh;y++)for(let x=0;x<bw;x++){let s=0,c=0;for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){const xx=x+i,yy=y+j;if(xx>=0&&yy>=0&&xx<bw&&yy<bh){s+=m[yy*bw+xx];c++}}o[y*bw+x]=s/c}m=o}
    for(let y=0;y<H;y++){let fy=(y+.5)/B-.5;fy=fy<0?0:fy>bh-1?bh-1:fy;const y0=fy|0,y1=Math.min(bh-1,y0+1),ty=fy-y0;
      for(let x=0;x<W;x++){let fx=(x+.5)/B-.5;fx=fx<0?0:fx>bw-1?bw-1:fx;const x0=fx|0,x1=Math.min(bw-1,x0+1),tx=fx-x0;
        const bg=(m[y0*bw+x0]*(1-tx)+m[y0*bw+x1]*tx)*(1-ty)+(m[y1*bw+x0]*(1-tx)+m[y1*bw+x1]*tx)*ty;
        const v=g[y*W+x]*255/Math.max(bg,8);n[y*W+x]=v>255?255:v}}
  }else n.set(g);
  let bin=new Uint8Array(W*H);for(let i=0;i<bin.length;i++)bin[i]=n[i]<st.thr?1:0;
  for(let k=0;k<Math.abs(st.bold);k++){const o=new Uint8Array(bin.length),grow=st.bold>0;
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=y*W+x,a=bin[i],l=x>0?bin[i-1]:0,r=x<W-1?bin[i+1]:0,u=y>0?bin[i-W]:0,d=y<H-1?bin[i+W]:0;
      o[i]=grow?(a|l|r|u|d):(a&l&r&u&d)}bin=o}
  /* forme connesse (8 vicini) */
  const lab=new Int32Array(W*H),par=[0],find=x=>{while(par[x]!==x){par[x]=par[par[x]];x=par[x]}return x};
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=y*W+x;if(!bin[i])continue;
    const nb=[x>0?lab[i-1]:0,y>0&&x>0?lab[i-W-1]:0,y>0?lab[i-W]:0,y>0&&x<W-1?lab[i-W+1]:0];let m=0;
    for(const v of nb)if(v){const r=find(v);if(!m||r<m)m=r}
    if(!m){m=par.length;par.push(m)}else for(const v of nb)if(v){const r=find(v);if(r!==m)par[r]=m}
    lab[i]=m}
  const N=par.length,x0=new Int32Array(N).fill(1e9),y0=new Int32Array(N).fill(1e9),x1=new Int32Array(N).fill(-1),y1=new Int32Array(N).fill(-1),ar=new Int32Array(N);
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=y*W+x;if(!lab[i])continue;const r=find(lab[i]);lab[i]=r;ar[r]++;
    if(x<x0[r])x0[r]=x;if(x>x1[r])x1[r]=x;if(y<y0[r])y0[r]=y;if(y>y1[r])y1[r]=y}
  for(let i=0;i<bin.length;i++)if(lab[i]&&ar[lab[i]]<st.clean)bin[i]=0;
  let bx=[];for(let r=1;r<N;r++)if(ar[r]>=Math.max(1,st.clean)&&par[r]===r)bx.push([x0[r],y0[r],x1[r]+1,y1[r]+1]);
  const md=st.merge;let ch=true;
  while(ch&&bx.length<4000){ch=false;
    for(let i=0;i<bx.length&&!ch;i++)for(let j=i+1;j<bx.length;j++){const a=bx[i],b=bx[j];
      const ov=Math.min(a[2],b[2])-Math.max(a[0],b[0]),gap=Math.max(a[1],b[1])-Math.min(a[3],b[3]);
      const inside=b[0]>=a[0]&&b[2]<=a[2]&&b[1]>=a[1]&&b[3]<=a[3]||a[0]>=b[0]&&a[2]<=b[2]&&a[1]>=b[1]&&a[3]<=b[3];
      if(inside||ov>=.4*Math.min(a[2]-a[0],b[2]-b[0])&&gap<=md){bx[i]=[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[2],b[2]),Math.max(a[3],b[3])];bx.splice(j,1);ch=true;break}}}
  return{W,H,bin,shapes:bx};
}
const procKey=s=>JSON.stringify([s.corners,s.rot||0,P.set.thr,P.set.light,P.set.clean,P.set.bold,P.set.merge]);
async function proc(s){
  const r=await rt(s),k=procKey(s);if(r.proc&&r.key===k)return r.proc;
  if(r.pp&&r.pk===k)return r.pp;r.pk=k;
  r.pp=new Promise(res=>setTimeout(()=>{const p=clean(warp(s,r));if(r.pk===k){r.proc=p;r.key=k;r.disp=null}res(p)},0));
  return r.pp;
}
/* dimensione dell'immagine raddrizzata senza calcolarla */
const wsize=s=>{const r=RT.get(s.id);if(r&&r.proc&&r.key===procKey(s))return[r.proc.W,r.proc.H];if(r&&r.img){const z=quadSize(s,r);return[z.W,z.H]}return[1000,1000]};

/* ---------- Lettere: misure e contorni ---------- */
const boxPx=(g,W,H)=>[Math.round(g.box[0]*W),Math.round(g.box[1]*H),Math.max(Math.round(g.box[0]*W)+1,Math.round(g.box[2]*W)),Math.max(Math.round(g.box[1]*H)+1,Math.round(g.box[3]*H))];
const med=a=>{if(!a.length)return 0;const b=[...a].sort((x,y)=>x-y);return b[b.length>>1]};
/* altezza delle maiuscole e linea di base, per foto: le lettere sulla stessa riga danno la base */
function metrics(){
  const out=new Map(),bySrc=new Map();
  for(const[ch,arr] of Object.entries(P.glyphs))arr.forEach(g=>{if(!bySrc.has(g.s))bySrc.set(g.s,[]);bySrc.get(g.s).push({ch,g})});
  for(const[sid,list] of bySrc){const s=srcById(sid);if(!s)continue;const[W,H]=wsize(s);
    const L=list.map(o=>({...o,b:boxPx(o.g,W,H)}));
    let ref=med(L.filter(o=>CAPS.has(o.ch)).map(o=>o.b[3]-o.b[1]));
    if(!ref)ref=med(L.filter(o=>XH.has(o.ch)).map(o=>o.b[3]-o.b[1]))/0.68;
    if(!ref)ref=med(L.map(o=>o.b[3]-o.b[1]))||100;
    for(const o of L){const cy=(o.b[1]+o.b[3])/2;
      const nb=L.filter(m=>!DESC.has(m.ch)&&!FLOAT.has(m.ch)&&Math.abs((m.b[1]+m.b[3])/2-cy)<ref*.7).map(m=>m.b[3]);
      let base=nb.length?med(nb):DESC.has(o.ch)?o.b[3]-ref*.28:FLOAT.has(o.ch)?cy+ref*.35:o.b[3];
      if(DESC.has(o.ch)&&nb.length)base=Math.min(base,o.b[3]);
      out.set(o.g,{W,H,b:o.b,scale:700/ref,base});}}
  return out;
}
/* contorno di un'immagine a pixel: lati fra inchiostro e carta, inchiostro sempre a destra */
function trace(bits,w,h,eps,R){
  const ink=(x,y)=>x>=0&&y>=0&&x<w&&y<h&&bits[y*w+x];
  const VW=w+1,fx=[],fy=[],tx_=[],ty_=[],dir=[],o1=new Int32Array(VW*(h+1)).fill(-1),o2=new Int32Array(VW*(h+1)).fill(-1);
  const add=(a,b,c,d,k)=>{const e=fx.length;fx.push(a);fy.push(b);tx_.push(c);ty_.push(d);dir.push(k);const v=b*VW+a;if(o1[v]<0)o1[v]=e;else o2[v]=e};
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){if(!bits[y*w+x])continue;
    if(!ink(x,y-1))add(x,y,x+1,y,0);if(!ink(x+1,y))add(x+1,y,x+1,y+1,1);if(!ink(x,y+1))add(x+1,y+1,x,y+1,2);if(!ink(x-1,y))add(x,y+1,x,y,3)}
  const used=new Uint8Array(fx.length),polys=[];
  for(let e0=0;e0<fx.length;e0++){if(used[e0])continue;const pts=[];let e=e0,guard=0;
    while(!used[e]&&guard++<4e6){used[e]=1;const nd=dir[e];
      if(!pts.length||dir[e]!==pts.lastDir){pts.push([fx[e],fy[e]]);pts.lastDir=nd}
      const v=ty_[e]*VW+tx_[e],a=o1[v],b=o2[v];let nx=-1;
      if(a>=0&&!used[a]&&b>=0&&!used[b])nx=dir[a]===(nd+3)%4?a:dir[b]===(nd+3)%4?b:a;
      else if(a>=0&&!used[a])nx=a;else if(b>=0&&!used[b])nx=b;
      if(nx<0)break;e=nx}
    if(pts.length>=3)polys.push(pts)}
  const out=[];
  for(const p of polys){
    let ar=0;for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length];ar+=a[0]*b[1]-b[0]*a[1]}
    if(Math.abs(ar)/2<4)continue;
    const s=rdpClosed(p,eps);if(s.length<3)continue;
    out.push(smooth(s,R));
  }
  return out;
}
function rdp(pts,eps){
  if(pts.length<3)return pts;const a=pts[0],b=pts[pts.length-1];let dm=-1,im=0;const dx=b[0]-a[0],dy=b[1]-a[1],L=Math.hypot(dx,dy)||1;
  for(let i=1;i<pts.length-1;i++){const d=Math.abs((pts[i][0]-a[0])*dy-(pts[i][1]-a[1])*dx)/L;if(d>dm){dm=d;im=i}}
  if(dm<=eps)return[a,b];const l=rdp(pts.slice(0,im+1),eps),r=rdp(pts.slice(im),eps);return l.slice(0,-1).concat(r);
}
function rdpClosed(p,eps){
  let far=0,dm=-1;for(let i=1;i<p.length;i++){const d=Math.hypot(p[i][0]-p[0][0],p[i][1]-p[0][1]);if(d>dm){dm=d;far=i}}
  const a=rdp(p.slice(0,far+1),eps),b=rdp(p.slice(far).concat([p[0]]),eps);return a.slice(0,-1).concat(b.slice(0,-1));
}
/* angoli vivi restano punti sulla curva; gli altri diventano controlli di una quadratica con raggio massimo R */
function smooth(p,R){
  const n=p.length,res=[];
  for(let i=0;i<n;i++){const A=p[(i+n-1)%n],V=p[i],B=p[(i+1)%n];
    const ux=V[0]-A[0],uy=V[1]-A[1],vx=B[0]-V[0],vy=B[1]-V[1],lu=Math.hypot(ux,uy)||1,lv=Math.hypot(vx,vy)||1;
    const turn=Math.acos(Math.max(-1,Math.min(1,(ux*vx+uy*vy)/(lu*lv))));
    if(turn>1.0){res.push({x:V[0],y:V[1],on:1});continue}
    const ka=Math.min(.5,R/lu),kb=Math.min(.5,R/lv);
    res.push({x:V[0]-ux*ka,y:V[1]-uy*ka,on:1},{x:V[0],y:V[1],on:0},{x:V[0]+vx*kb,y:V[1]+vy*kb,on:1});
  }
  const o=[];for(const q of res){const l=o[o.length-1];if(l&&l.on&&q.on&&Math.abs(l.x-q.x)<1e-6&&Math.abs(l.y-q.y)<1e-6)continue;o.push(q)}
  if(o.length>1){const f=o[0],l=o[o.length-1];if(f.on&&l.on&&Math.abs(f.x-l.x)<1e-6&&Math.abs(f.y-l.y)<1e-6)o.pop()}
  return o;
}
const GC=new Map();   // cache dei contorni e delle maschere
async function glyphData(g,M){
  const s=srcById(g.s);if(!s||!M)return null;const p=await proc(s),m=M.get(g);if(!m)return null;
  const b=boxPx(g,p.W,p.H),st=P.set,key=JSON.stringify([procKey(s),b,st.simp,st.side,g.lsb,g.rsb,g.dy,m.base,m.scale]);
  const c=GC.get(g);if(c&&c.key===key)return c;
  const w=b[2]-b[0],h=b[3]-b[1],bits=new Uint8Array(w*h);
  for(let y=0;y<h;y++){const yy=b[1]+y;if(yy<0||yy>=p.H)continue;for(let x=0;x<w;x++){const xx=b[0]+x;if(xx>=0&&xx<p.W)bits[y*w+x]=p.bin[yy*p.W+xx]}}
  const px=trace(bits,w,h,st.simp,Math.max(2,h*.12));
  const sc=m.scale,ox=st.side+g.lsb;
  const cs=px.map(c=>c.map(q=>({x:Math.round(q.x*sc+ox),y:Math.round((m.base-(b[1]+q.y))*sc+g.dy),on:q.on})).reverse());
  const mask=mk(w,h),mx=mask.getContext('2d'),id=mx.createImageData(w,h);for(let i=0;i<bits.length;i++)id.data[i*4+3]=bits[i]?255:0;mx.putImageData(id,0,0);
  const d={key,cs,adv:Math.max(1,Math.round(w*sc+2*st.side+g.lsb+g.rsb)),mask,w,h,sc,ox,top:(m.base-b[1])*sc+g.dy};
  GC.set(g,d);return d;
}
/* tutte le lettere pronte (le foto si elaborano una volta) */
async function allData(){
  const used=new Set();for(const a of Object.values(P.glyphs))for(const g of a)used.add(g.s);
  for(const id of used){const s=srcById(id);if(s)await proc(s)}
  const M=metrics(),D={};
  for(const[ch,arr] of Object.entries(P.glyphs)){D[ch]=[];for(const g of arr){const d=await glyphData(g,M);if(d)D[ch].push(d)}if(!D[ch].length)delete D[ch]}
  return D;
}
/* percorso di un contorno TrueType (quadratiche con punti impliciti) */
function addContours(path,cs,X,Y,k){
  for(const c of cs){if(c.length<2)continue;const n=c.length;let st=c.findIndex(p=>p.on);let start;
    if(st<0){start={x:(c[0].x+c[1].x)/2,y:(c[0].y+c[1].y)/2};st=0}else start=c[st];
    const T=p=>[X+p.x*k,Y-p.y*k];path.moveTo(...T(start));let ctrl=null;
    for(let i=1;i<=n;i++){const p=c[(st+i)%n];
      if(p.on){if(ctrl)path.quadraticCurveTo(...T(ctrl),...T(p));else path.lineTo(...T(p));ctrl=null}
      else{if(ctrl){const m={x:(ctrl.x+p.x)/2,y:(ctrl.y+p.y)/2};path.quadraticCurveTo(...T(ctrl),...T(m))}ctrl=p}}
    if(ctrl)path.quadraticCurveTo(...T(ctrl),...T(start));path.closePath()}
}

/* ---------- File TTF ---------- */
function buildTTF(name,list){
  const glyphs=[{adv:500,cs:[[{x:50,y:0,on:1},{x:50,y:700,on:1},{x:450,y:700,on:1},{x:450,y:0,on:1}]]},{uni:32,adv:P.set.space,cs:[]},...list];
  const gl=[],loca=[0];let off=0;const bb=[32767,32767,-32768,-32768];let maxP=0,maxC=0,advMax=0,minL=32767,minR=32767,maxE=-32768,sumAdv=0,nAdv=0;const met=[];
  for(const g of glyphs){
    const cs=g.cs.map(c=>{const o=[];for(const p of c){const l=o[o.length-1];if(l&&l.x===p.x&&l.y===p.y&&l.on===p.on)continue;o.push(p)}return o}).filter(c=>c.length>=2);
    advMax=Math.max(advMax,g.adv);if(g.adv>0){sumAdv+=g.adv;nAdv++}
    if(!cs.length){gl.push(new Uint8Array(0));loca.push(off);met.push([g.adv,0]);continue}
    const pts=cs.flat();let x0=32767,y0=32767,x1=-32768,y1=-32768;for(const p of pts){x0=Math.min(x0,p.x);y0=Math.min(y0,p.y);x1=Math.max(x1,p.x);y1=Math.max(y1,p.y)}
    bb[0]=Math.min(bb[0],x0);bb[1]=Math.min(bb[1],y0);bb[2]=Math.max(bb[2],x1);bb[3]=Math.max(bb[3],y1);
    maxP=Math.max(maxP,pts.length);maxC=Math.max(maxC,cs.length);minL=Math.min(minL,x0);minR=Math.min(minR,g.adv-x1);maxE=Math.max(maxE,x1);
    const np=pts.length,sz=10+2*cs.length+2+np+4*np,pad=(sz+3)&~3,u=new Uint8Array(pad),dv=new DataView(u.buffer);
    dv.setInt16(0,cs.length);dv.setInt16(2,x0);dv.setInt16(4,y0);dv.setInt16(6,x1);dv.setInt16(8,y1);
    let o=10,e=-1;for(const c of cs){e+=c.length;dv.setUint16(o,e);o+=2}dv.setUint16(o,0);o+=2;
    for(const p of pts)u[o++]=p.on?1:0;
    let px=0;for(const p of pts){dv.setInt16(o,p.x-px);px=p.x;o+=2}
    let py=0;for(const p of pts){dv.setInt16(o,p.y-py);py=p.y;o+=2}
    gl.push(u);off+=pad;loca.push(off);met.push([g.adv,x0]);
  }
  if(bb[0]>bb[2]){bb[0]=0;bb[1]=0;bb[2]=0;bb[3]=0}
  const NG=glyphs.length,T={},D=n=>{const u=new Uint8Array(n);return[u,new DataView(u.buffer)]};
  const asc=Math.max(bb[3],800),dsc=Math.max(-bb[1],200);
  {const[u,d]=D(54);d.setUint32(0,0x10000);d.setUint32(4,0x10000);d.setUint32(12,0x5F0F3CF5);d.setUint16(16,0x000B);d.setUint16(18,1000);
    const t=Math.floor(Date.now()/1000)+2082844800;d.setUint32(24,t);d.setUint32(32,t);d.setInt16(36,bb[0]);d.setInt16(38,bb[1]);d.setInt16(40,bb[2]);d.setInt16(42,bb[3]);
    d.setUint16(46,8);d.setInt16(48,2);d.setInt16(50,1);d.setInt16(52,0);T.head=u}
  {const[u,d]=D(36);d.setUint32(0,0x10000);d.setInt16(4,asc);d.setInt16(6,-dsc);d.setInt16(8,0);d.setUint16(10,advMax);d.setInt16(12,minL===32767?0:minL);d.setInt16(14,minR===32767?0:minR);d.setInt16(16,maxE===-32768?0:maxE);
    d.setInt16(18,1);d.setInt16(20,0);d.setUint16(34,NG);T.hhea=u}
  {const[u,d]=D(4*NG);met.forEach(([a,l],i)=>{d.setUint16(i*4,a);d.setInt16(i*4+2,l)});T.hmtx=u}
  {const[u,d]=D(32);d.setUint32(0,0x10000);d.setUint16(4,NG);d.setUint16(6,maxP);d.setUint16(8,maxC);d.setUint16(14,2);T.maxp=u}
  {const g=new Uint8Array(off);let o=0;for(const x of gl){g.set(x,o);o+=x.length}T.glyf=g.length?g:new Uint8Array(4)}
  {const[u,d]=D(4*(NG+1));loca.forEach((v,i)=>d.setUint32(i*4,v));T.loca=u}
  const map=glyphs.map((g,i)=>[g.uni,i]).filter(x=>x[0]!=null).sort((a,b)=>a[0]-b[0]);
  {const segs=[...map.map(([c,i])=>[c,c,(i-c)&0xFFFF]),[0xFFFF,0xFFFF,1]],n=segs.length,len=16+8*n,[u,d]=D(12+len);
    d.setUint16(0,0);d.setUint16(2,2);d.setUint16(4,0);d.setUint16(6,3);d.setUint32(8,12);
    let o=12;d.setUint16(o,4);d.setUint16(o+2,len);d.setUint16(o+4,0);const sr=2*Math.pow(2,Math.floor(Math.log2(n)));
    d.setUint16(o+6,2*n);d.setUint16(o+8,sr);d.setUint16(o+10,Math.log2(sr/2));d.setUint16(o+12,2*n-sr);o+=14;
    segs.forEach(s=>{d.setUint16(o,s[1]);o+=2});o+=2;segs.forEach(s=>{d.setUint16(o,s[0]);o+=2});segs.forEach(s=>{d.setUint16(o,s[2]);o+=2});o+=2*n;
    /* stessa tabella anche per piattaforma 3/1 */
    const u2=new Uint8Array(20+len),d2=new DataView(u2.buffer);d2.setUint16(0,0);d2.setUint16(2,2);d2.setUint16(4,0);d2.setUint16(6,3);d2.setUint32(8,20);d2.setUint16(12,3);d2.setUint16(14,1);d2.setUint32(16,20);
    u2.set(u.subarray(12),20);T.cmap=u2}
  {const[u,d]=D(96),first=map.length?map[0][0]:32,last=map.length?map[map.length-1][0]:32;
    d.setUint16(0,4);d.setInt16(2,nAdv?Math.round(sumAdv/nAdv):500);d.setUint16(4,400);d.setUint16(6,5);d.setUint16(8,0);
    d.setInt16(10,650);d.setInt16(12,600);d.setInt16(16,75);d.setInt16(18,650);d.setInt16(20,600);d.setInt16(24,350);d.setInt16(26,50);d.setInt16(28,300);
    d.setUint32(42,3);d.setUint32(46,map.some(m=>m[0]===0x20AC)?2:0);u.set([78,79,78,69],58);d.setUint16(62,0x40);d.setUint16(64,Math.min(first,0xFFFF));d.setUint16(66,Math.min(last,0xFFFF));
    d.setInt16(68,800);d.setInt16(70,-200);d.setInt16(72,200);d.setUint16(74,asc);d.setUint16(76,dsc);d.setUint32(78,1);d.setInt16(86,480);d.setInt16(88,700);d.setUint16(92,32);T['OS/2']=u}
  {const ps=(name.normalize('NFD').replace(/[^A-Za-z0-9-]/g,'')||'CustomFont').slice(0,60)+'-Regular';
    const recs=[[1,name],[2,'Regular'],[3,name+' 1.0'],[4,name],[5,'Version 1.000'],[6,ps]].map(([id,s])=>{const b=new Uint8Array(s.length*2);for(let i=0;i<s.length;i++){b[i*2]=s.charCodeAt(i)>>8;b[i*2+1]=s.charCodeAt(i)&255}return[id,b]});
    const so=6+12*recs.length,tot=so+recs.reduce((a,r)=>a+r[1].length,0),[u,d]=D(tot);d.setUint16(0,0);d.setUint16(2,recs.length);d.setUint16(4,so);
    let o=6,so2=0;for(const[id,b] of recs){d.setUint16(o,3);d.setUint16(o+2,1);d.setUint16(o+4,0x409);d.setUint16(o+6,id);d.setUint16(o+8,b.length);d.setUint16(o+10,so2);u.set(b,so+so2);so2+=b.length;o+=12}T.name=u}
  {const[u,d]=D(32);d.setUint32(0,0x30000);d.setInt16(8,-100);d.setInt16(10,50);T.post=u}
  const tags=Object.keys(T).sort(),n=tags.length,pad=x=>(x+3)&~3;let size=12+16*n;for(const t of tags)size+=pad(T[t].length);
  const F=new Uint8Array(size),dv=new DataView(F.buffer),es=Math.floor(Math.log2(n)),sr=16*Math.pow(2,es);
  dv.setUint32(0,0x10000);dv.setUint16(4,n);dv.setUint16(6,sr);dv.setUint16(8,es);dv.setUint16(10,n*16-sr);
  const sum=(u,o,l)=>{let s=0;for(let i=0;i<l;i+=4)s=(s+((u[o+i]<<24|u[o+i+1]<<16|u[o+i+2]<<8|u[o+i+3])>>>0))>>>0;return s};
  let o=12+16*n,headOff=0;
  tags.forEach((t,i)=>{const u=T[t];F.set(u,o);const r=12+16*i;for(let k=0;k<4;k++)F[r+k]=t.charCodeAt(k);
    dv.setUint32(r+4,sum(F,o,pad(u.length)));dv.setUint32(r+8,o);dv.setUint32(r+12,u.length);if(t==='head')headOff=o;o+=pad(u.length)});
  dv.setUint32(headOff+8,(0xB1B0AFBA-sum(F,0,F.length))>>>0);
  return F.buffer;
}
async function makeTTF(){
  const D=await allData(),list=[];
  for(const ch of Object.keys(D).sort((a,b)=>a.codePointAt(0)-b.codePointAt(0))){const d=D[ch][0],c=ch.codePointAt(0);if(c>0xFFFF||c===32)continue;list.push({uni:c,adv:d.adv,cs:d.cs})}
  return buildTTF(P.name.trim()||'Mio font',list);
}
function registerFont(id,name,ttf){
  const css='CU '+id,old=FACES.get(id);
  let F=fonts.find(x=>x.cid===id);if(!F){F={f:name,c:'c',up:[400],it:[],v:0,src:'c',css,cid:id};fonts.unshift(F)}
  F.f=name;if(F.url)URL.revokeObjectURL(F.url);F.url=URL.createObjectURL(new Blob([ttf],{type:'font/ttf'}));
  const ff=new FontFace(css,ttf.slice(0));
  return ff.load().then(()=>{if(old)document.fonts.delete(old);document.fonts.add(ff);FACES.set(id,ff);PF.fontsChanged()}).catch(()=>notice('il font non si carica: '+name));
}
function unregisterFont(id){const i=fonts.findIndex(x=>x.cid===id);if(i>=0){if(fonts[i].url)URL.revokeObjectURL(fonts[i].url);fonts.splice(i,1)}const f=FACES.get(id);if(f)document.fonts.delete(f);FACES.delete(id);PF.fontsChanged()}

/* ---------- Salvataggio ---------- */
const plain=()=>({id:P.id,name:P.name,set:P.set,glyphs:P.glyphs,cur:P.cur,sel:P.sel,addVar:P.addVar,tab:P.tab,mode:P.mode,prev:P.prev,comp:P.comp,
  sources:P.sources.map(s=>({id:s.id,rot:s.rot||0,corners:s.corners}))});
let pt=0,building=null;
function changed(fast){clearTimeout(pt);pt=setTimeout(persist,fast?50:700)}
async function persist(){
  const id=P.id;let ttf=null;
  try{ttf=await makeTTF()}catch(e){console.error(e)}
  if(id!==P.id)return;
  const rec={...plain(),sources:P.sources.map(s=>({id:s.id,rot:s.rot||0,corners:s.corners,blob:s.blob})),ttf,updated:Date.now()};
  await dbPut(rec);
  if(ttf&&Object.keys(P.glyphs).length)await registerFont(P.id,P.name.trim()||'Mio font',ttf);
  S.cuLast=P.id;save();await refreshProjects();
}
async function refreshProjects(){
  const all=await dbAll();projects=all.map(r=>({id:r.id,name:r.name,updated:r.updated||0})).sort((a,b)=>b.updated-a.updated);
  const sel=$('#cuProj');sel.innerHTML=projects.map(p=>`<option value="${esc(p.id)}"${p.id===P.id?' selected':''}>${esc(p.name)}</option>`).join('')||'<option>—</option>';
}
async function openProject(rec){
  P=Object.assign(defP(),rec,{set:Object.assign(defP().set,rec.set||{}),prev:Object.assign(defP().prev,rec.prev||{}),comp:Object.assign(defP().comp,rec.comp||{})});
  P.sources=(rec.sources||[]).filter(s=>s.blob);delete P.ttf;delete P.updated;
  RT.clear();GC.clear();for(const k in VS)delete VS[k];
  P.cur=Math.min(P.cur|0,Math.max(0,P.sources.length-1));
  S.cuLast=P.id;save();fitPending=true;await refreshProjects();show();
}

/* ---------- ZIP ---------- */
const CRC=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
const crc32=u=>{let c=~0;for(let i=0;i<u.length;i++)c=CRC[(c^u[i])&255]^(c>>>8);return(~c)>>>0};
function zip(files){
  const en=new TextEncoder(),parts=[],cd=[];let off=0;
  for(const f of files){const nm=en.encode(f.name),crc=crc32(f.data),sz=f.data.length;
    const h=new DataView(new ArrayBuffer(30));h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x0800,true);h.setUint16(12,0x21,true);h.setUint32(14,crc,true);h.setUint32(18,sz,true);h.setUint32(22,sz,true);h.setUint16(26,nm.length,true);
    parts.push(new Uint8Array(h.buffer),nm,f.data);
    const c=new DataView(new ArrayBuffer(46));c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x0800,true);c.setUint16(14,0x21,true);c.setUint32(16,crc,true);c.setUint32(20,sz,true);c.setUint32(24,sz,true);c.setUint16(28,nm.length,true);c.setUint32(42,off,true);
    cd.push(new Uint8Array(c.buffer),nm);off+=30+nm.length+sz}
  const cs=cd.reduce((a,b)=>a+b.length,0),e=new DataView(new ArrayBuffer(22));e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,cs,true);e.setUint32(16,off,true);
  return new Blob([...parts,...cd,new Uint8Array(e.buffer)],{type:'application/zip'});
}
async function unzip(buf){
  const u=new Uint8Array(buf),dv=new DataView(buf);let e=-1;
  for(let i=u.length-22;i>=Math.max(0,u.length-65558);i--)if(dv.getUint32(i,true)===0x06054b50){e=i;break}
  if(e<0)throw new Error('zip');const n=dv.getUint16(e+10,true);let p=dv.getUint32(e+16,true);const out={},dec=new TextDecoder();
  for(let k=0;k<n;k++){const m=dv.getUint16(p+10,true),cs=dv.getUint32(p+20,true),nl=dv.getUint16(p+28,true),xl=dv.getUint16(p+30,true),cl=dv.getUint16(p+32,true),lo=dv.getUint32(p+42,true);
    const name=dec.decode(u.subarray(p+46,p+46+nl));p+=46+nl+xl+cl;const ds=lo+30+dv.getUint16(lo+26,true)+dv.getUint16(lo+28,true);let data=u.subarray(ds,ds+cs);
    if(m===8)data=new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());else if(m!==0)continue;
    out[name]=data}
  return out;
}
const fname=()=>(P.name.trim()||'Mio font').replace(/[\\/:*?"<>|]+/g,'-');
const download=(blob,name)=>{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),8000)};
async function saveZip(){
  notice('preparo lo zip…');const ttf=await makeTTF(),files=[],en=new TextEncoder(),meta=plain();
  meta.app='provafont-custom';meta.v=1;
  meta.sources=await Promise.all(P.sources.map(async(s,i)=>{const file=`foto/${String(i+1).padStart(2,'0')}.jpg`;files.push({name:file,data:new Uint8Array(await s.blob.arrayBuffer())});return{id:s.id,file,rot:s.rot||0,corners:s.corners}}));
  files.unshift({name:'progetto.json',data:en.encode(JSON.stringify(meta,null,1))});
  files.push({name:fname()+'.ttf',data:new Uint8Array(ttf)});
  download(zip(files),fname()+'.zip');notice('salvato '+fname()+'.zip');
}
async function openZip(file){
  try{const z=await unzip(await file.arrayBuffer()),key=Object.keys(z).find(k=>/(^|\/)progetto\.json$/.test(k));
    if(!key){notice('nello zip manca progetto.json');return}
    const pre=key.slice(0,-'progetto.json'.length),meta=JSON.parse(new TextDecoder().decode(z[key]));
    meta.sources=(meta.sources||[]).map(s=>({id:s.id||uid('s'),rot:s.rot||0,corners:s.corners||[[0,0],[1,0],[1,1],[0,1]],blob:z[pre+s.file]?new Blob([z[pre+s.file]],{type:'image/jpeg'}):null})).filter(s=>s.blob);
    meta.id=meta.id||uid('p');await openProject(meta);changed(true);notice('aperto '+P.name);
  }catch(e){console.error(e);notice('non riesco ad aprire lo zip')}
}

/* ---------- Interfaccia ---------- */
const cv=$('#cuCanvas'),view=$('#cuView'),pc=$('#cuPrev');
let V={s:1,ox:0,oy:0},fitPending=true,hover=-1,drag=null,DATA={},dataT=0;
const ink=()=>getComputedStyle(document.documentElement).getPropertyValue('--ink').trim()||'#000';
const surf=()=>getComputedStyle(document.documentElement).getPropertyValue('--surface').trim()||'#fff';
async function refreshData(){const t=++dataT,D=await allData();if(t!==dataT)return;DATA=D;drawGrid();drawPrev();if(P.tab!=='src')drawMain()}
let rdT=0;const soon=()=>{clearTimeout(rdT);rdT=setTimeout(refreshData,60)};

function drawGrid(){
  const n=CHARS.filter(c=>P.glyphs[c]&&P.glyphs[c].length).length,extra=Object.keys(P.glyphs).filter(c=>!CHARS.includes(c)&&P.glyphs[c].length);
  $('#cuCount').textContent=`${n} di ${CHARS.length}`;
  $('#cuGrid').innerHTML=[...CHARS,...extra].map(c=>{const a=P.glyphs[c]||[];return `<button class="cu-cell${c===P.sel?' sel':''}${a.length?' has':''}" data-c="${esc(c)}"><span class="cu-ch">${esc(c)}</span>${a.length>1?`<span class="cu-n">${a.length}</span>`:''}<canvas width="72" height="72"></canvas></button>`}).join('');
  const col=ink();
  $('#cuGrid').querySelectorAll('.cu-cell.has').forEach(b=>{const c=b.dataset.c,d=(DATA[c]||[])[Math.min(VS[c]||0,(DATA[c]||[]).length-1)];if(!d)return;
    const x=b.querySelector('canvas').getContext('2d');let u=0.06;const W=d.w*d.sc*u,H=d.h*d.sc*u;if(W>66||H>66)u*=Math.min(66/W,66/H);
    x.drawImage(d.mask,36-d.w*d.sc*u/2,58-d.top*u,d.w*d.sc*u,d.h*d.sc*u);
    x.globalCompositeOperation='source-in';x.fillStyle=b.classList.contains('sel')?surf():col;x.fillRect(0,0,72,72)});
  if(S.page==='cus')$('#count').textContent=`${P.name} · ${n} di ${CHARS.length} caratteri`;
}
function fit(img){const r=view.getBoundingClientRect(),k=Math.min((r.width-28)/img.width,(r.height-28)/img.height);V={s:k,ox:(r.width-img.width*k)/2,oy:(r.height-img.height*k)/2}}
function sizeCanvas(c,box){const r=box.getBoundingClientRect(),d=devicePixelRatio||1;c.width=Math.max(1,Math.round(r.width*d));c.height=Math.max(1,Math.round(r.height*d));c.style.width=r.width+'px';c.style.height=r.height+'px';const x=c.getContext('2d');x.setTransform(d,0,0,d,0,0);return[x,r.width,r.height]}
async function drawMain(){
  if(S.page!=='cus')return;
  $('#cuEmpty').hidden=P.tab==='comp'||!!P.sources.length;
  if(P.tab==='src')return drawSrc();if(P.tab==='let')return drawLet();return drawComp();
}
async function drawSrc(){
  const s=curSrc();let[x,w,h]=sizeCanvas(cv,view);x.clearRect(0,0,w,h);if(!s)return;
  const r=await rt(s);
  if(P.mode==='fix'){
    if(fitPending){fit(r.img);fitPending=false}
    x.imageSmoothingQuality='high';x.drawImage(r.img,V.ox,V.oy,r.img.width*V.s,r.img.height*V.s);
    const q=s.corners.map(([a,b])=>[V.ox+a*r.img.width*V.s,V.oy+b*r.img.height*V.s]);
    x.save();x.beginPath();q.forEach((p,i)=>i?x.lineTo(...p):x.moveTo(...p));x.closePath();x.lineWidth=3;x.strokeStyle='#fff';x.stroke();x.lineWidth=1;x.strokeStyle='#000';x.stroke();
    q.forEach(p=>{x.beginPath();x.arc(p[0],p[1],7,0,Math.PI*2);x.fillStyle='#fff';x.fill();x.strokeStyle='#000';x.stroke();x.beginPath();x.arc(p[0],p[1],1.5,0,Math.PI*2);x.fillStyle='#000';x.fill()});x.restore();
    return;
  }
  const p=await proc(s);if(curSrc()!==s||P.tab!=='src'||P.mode!=='asg')return;
  [x,w,h]=sizeCanvas(cv,view);x.clearRect(0,0,w,h);
  if(fitPending){fit({width:p.W,height:p.H});fitPending=false}
  if(!r.disp||r.dispCol!==ink()){const c=mk(p.W,p.H),cx=c.getContext('2d'),id=cx.createImageData(p.W,p.H);for(let i=0;i<p.bin.length;i++)id.data[i*4+3]=p.bin[i]?255:0;cx.putImageData(id,0,0);cx.globalCompositeOperation='source-in';cx.fillStyle=ink();cx.fillRect(0,0,p.W,p.H);r.disp=c;r.dispCol=ink()}
  x.imageSmoothingQuality='high';x.drawImage(r.disp,V.ox,V.oy,p.W*V.s,p.H*V.s);
  const T=b=>[V.ox+b[0]*V.s,V.oy+b[1]*V.s,(b[2]-b[0])*V.s,(b[3]-b[1])*V.s],ag=assignedIn(s.id,p);
  x.lineWidth=1;x.strokeStyle=ink();
  p.shapes.forEach((b,i)=>{if(ag.some(a=>iou(a.b,b)>.5))return;const[X,Y,W,H]=T(b);x.setLineDash(i===hover?[]:[2,3]);x.strokeRect(X-.5,Y-.5,W+1,H+1)});
  x.setLineDash([]);x.font='12px "Nimbus Sans", sans-serif';x.textBaseline='top';
  for(const a of ag){const[X,Y,W,H]=T(a.b),sel=a.ch===P.sel;x.strokeRect(X-.5,Y-.5,W+1,H+1);const tw=x.measureText(a.ch).width+6;
    x.fillStyle=sel?ink():surf();x.fillRect(X-.5,Y-15,tw,15);x.strokeRect(X-.5,Y-15,tw,15);x.fillStyle=sel?surf():ink();x.fillText(a.ch,X+2.5,Y-13)}
    if(drag&&drag.rect){const a=drag.rect;x.setLineDash([4,3]);x.strokeRect(Math.min(a[0],a[2])+.5,Math.min(a[1],a[3])+.5,Math.abs(a[2]-a[0]),Math.abs(a[3]-a[1]))}
}
const iou=(a,b)=>{const w=Math.min(a[2],b[2])-Math.max(a[0],b[0]),h=Math.min(a[3],b[3])-Math.max(a[1],b[1]);if(w<=0||h<=0)return 0;const i=w*h;return i/((a[2]-a[0])*(a[3]-a[1])+(b[2]-b[0])*(b[3]-b[1])-i)};
function assignedIn(sid,p){const o=[];for(const[ch,arr] of Object.entries(P.glyphs))arr.forEach((g,vi)=>{if(g.s===sid)o.push({ch,vi,g,b:boxPx(g,p.W,p.H)})});return o}
function drawLet(){
  const[x,w,h]=sizeCanvas(cv,view);x.clearRect(0,0,w,h);const arr=DATA[P.sel]||[],d=arr[Math.min(VS[P.sel]||0,arr.length-1)];
  if(!d){x.fillStyle=ink();x.font='italic 13px "Nimbus Sans", sans-serif';x.textAlign='center';x.fillText(P.glyphs[P.sel]&&P.glyphs[P.sel].length?'…':'Nessuna forma per «'+P.sel+'»: assegnala nella foto',w/2,h/2);x.textAlign='left';return}
  const top=Math.max(900,d.top+50),bot=Math.min(-300,d.top-d.h*d.sc-50),k=Math.min((h-40)/(top-bot),(w-40)/Math.max(d.adv,600)),X=(w-d.adv*k)/2,Y=20+top*k,col=ink();
  x.strokeStyle=col;x.lineWidth=1;x.setLineDash([2,3]);
  for(const[y,lb] of [[0,'base'],[700,'maiuscole'],[480,'x']]){x.beginPath();x.moveTo(0,Y-y*k+.5);x.lineTo(w,Y-y*k+.5);x.stroke();x.fillStyle=col;x.font='italic 12px "Nimbus Sans", sans-serif';x.fillText(lb,8,Y-y*k-4)}
  for(const xx of [0,d.adv]){x.beginPath();x.moveTo(X+xx*k+.5,0);x.lineTo(X+xx*k+.5,h);x.stroke()}
  x.setLineDash([]);x.globalAlpha=.18;const m=tint(d.mask,col);x.drawImage(m,X+d.ox*k,Y-d.top*k,d.w*d.sc*k,d.h*d.sc*k);x.globalAlpha=1;
  const p=new Path2D();addContours(p,d.cs,X,Y,k);x.fillStyle=col;x.globalAlpha=.85;x.fill(p,'nonzero');x.globalAlpha=1;
  x.strokeStyle=surf();x.stroke(p);
}
const tint=(m,col)=>{const c=mk(m.width,m.height),x=c.getContext('2d');x.drawImage(m,0,0);x.globalCompositeOperation='source-in';x.fillStyle=col;x.fillRect(0,0,c.width,c.height);return c};

/* Testo con le lettere fatte a mano: celle come in LEDWALL (righe orizzontali o verticali, rotazione) */
const hash=i=>{let h=i*2654435761>>>0;h^=h>>>15;return h};
function pickG(ch,i){const a=DATA[ch];if(!a||!a.length)return null;return a.length>1?a[hash(i)%a.length]:a[0]}
function layoutCell(c){ /* unità del font (1000 = corpo) */
  const ls=c.ls*1000,lines=String(c.text).split('\n');let idx=0;
  if(c.dir==='v'){const step=1000*(1+c.ls),colW=1000*c.lh;
    const cols=lines.map(l=>[...l].map(ch=>({ch,g:ch===' '?null:pickG(ch,idx++)})));
    return{v:1,cols,step,colW,bw:Math.max(colW,cols.length*colW),bh:Math.max(step,...cols.map(a=>a.length*step))}}
  const L=lines.map(l=>{let x=0;const it=[...l].map(ch=>{const g=ch===' '?null:pickG(ch,idx++),o={ch,g,x};x+=(g?g.adv:P.set.space)+ls;return o});return{it,w:Math.max(0,x-(it.length?ls:0))}});
  const lh=1000*c.lh;return{lines:L,lh,bw:Math.max(1,...L.map(l=>l.w)),bh:Math.max(lh,L.length*lh)};
}
function drawCellG(x,c,k,mode,col){
  const o=layoutCell(c);x.save();x.translate(c.x,c.y);x.rotate(c.rot*Math.PI/180);
  const put=(g,X,Y)=>{if(!g)return;if(mode==='v'){const p=new Path2D();addContours(p,g.cs,X,Y,k);x.fill(p,'nonzero')}else x.drawImage(g.mask,X+g.ox*k,Y-g.top*k,g.w*g.sc*k,g.h*g.sc*k)};
  x.fillStyle=col;
  if(o.v){o.cols.forEach((a,j)=>{const cx=(-o.bw/2+(j+.5)*o.colW)*k,hh=a.length*o.step,y0=c.align==='l'?-o.bh/2:c.align==='r'?o.bh/2-hh:-hh/2;
      a.forEach((it,i)=>{const adv=it.g?it.g.adv:P.set.space;put(it.g,cx-adv*k/2,(y0+i*o.step+o.step/2+350)*k)})})}
  else o.lines.forEach((l,i)=>{const x0=c.align==='l'?-o.bw/2:c.align==='r'?o.bw/2-l.w:-l.w/2,base=-o.bh/2+i*o.lh+o.lh/2+350;
    l.it.forEach(it=>put(it.g,(x0+it.x)*k,base*k))});
  x.restore();return{w:o.bw*k,h:o.bh*k};
}
/* disegna celle su un livello: in raster le maschere si colorano tutte insieme */
function renderCells(x,cells,w,h,mode,col){
  if(mode==='v'){x.fillStyle=col;return cells.map(c=>drawCellG(x,c,c.size/1000,'v',col))}
  const L=mk(Math.max(1,Math.ceil(w)),Math.max(1,Math.ceil(h))),lx=L.getContext('2d'),T=x.getTransform();lx.setTransform(T);
  const boxes=cells.map(c=>drawCellG(lx,c,c.size/1000,'r',col));
  lx.setTransform(1,0,0,1,0,0);lx.globalCompositeOperation='source-in';lx.fillStyle=col;lx.fillRect(0,0,L.width,L.height);
  x.save();x.setTransform(1,0,0,1,0,0);x.drawImage(L,0,0);x.restore();return boxes;
}
function drawPrev(){
  if(S.page!=='cus'||P.tab==='comp')return;const box=$('#cuPrevBox'),[x,w,h]=sizeCanvas(pc,box);x.clearRect(0,0,w,h);
  if(!Object.keys(DATA).length){x.fillStyle=ink();x.font='italic 13px "Nimbus Sans", sans-serif';x.fillText('L\'anteprima compare quando assegni le prime lettere',14,h/2);return}
  const c={text:P.prev.text||' ',x:0,y:0,rot:0,align:'l',dir:'h',lh:1.1,ls:0,size:1000},o=layoutCell(c);
  let size=Math.min(h*.62,(w-28)/o.bw*1000);size=Math.max(6,size);c.size=size;c.x=14+o.bw*size/1000/2;c.y=h/2;
  renderCells(x,[c],w*(devicePixelRatio||1),h*(devicePixelRatio||1),P.prev.mode,ink());
}
function drawComp(){
  const C=P.comp,[x,w,h]=sizeCanvas(cv,view);x.clearRect(0,0,w,h);const k=Math.min((w-28)/C.w,(h-28)/C.h),X=(w-C.w*k)/2,Y=(h-C.h*k)/2;
  if(C.bg==='t'){const t=8;for(let yy=0;yy<C.h*k;yy+=t)for(let xx=0;xx<C.w*k;xx+=t){x.fillStyle=((xx+yy)/t)%2?'#d8d8d8':'#f4f4f4';x.fillRect(X+xx,Y+yy,Math.min(t,C.w*k-xx),Math.min(t,C.h*k-yy))}}
  else{x.fillStyle=C.bg==='k'?'#000':'#fff';x.fillRect(X,Y,C.w*k,C.h*k)}
  x.strokeStyle=ink();x.lineWidth=1;x.strokeRect(X-.5,Y-.5,C.w*k+1,C.h*k+1);
  x.save();x.beginPath();x.rect(X,Y,C.w*k,C.h*k);x.clip();x.translate(X,Y);x.scale(k,k);
  const d=devicePixelRatio||1,boxes=renderCells(x,C.cells,w*d,h*d,C.mode,C.color);x.restore();
  const c=C.cells[C.cur],b=boxes[C.cur];
  if(c&&b){x.save();x.globalCompositeOperation='difference';x.strokeStyle='#fff';x.setLineDash([4,3]);x.translate(X+c.x*k,Y+c.y*k);x.rotate(c.rot*Math.PI/180);x.strokeRect(-b.w*k/2,-b.h*k/2,b.w*k,b.h*k);x.restore()}
  V.comp={k,X,Y,boxes};
}

/* ---------- Eventi sulla vista ---------- */
const toImg=(e)=>{const r=cv.getBoundingClientRect();return[(e.clientX-r.left-V.ox)/V.s,(e.clientY-r.top-V.oy)/V.s,e.clientX-r.left,e.clientY-r.top]};
view.addEventListener('wheel',e=>{if(P.tab!=='src'||!curSrc())return;e.preventDefault();const r=cv.getBoundingClientRect(),mx=e.clientX-r.left,my=e.clientY-r.top;
  if(e.ctrlKey||e.metaKey){const f=Math.exp(-e.deltaY*.01),s=Math.min(40,Math.max(.02,V.s*f));V.ox=mx-(mx-V.ox)*s/V.s;V.oy=my-(my-V.oy)*s/V.s;V.s=s}
  else{V.ox-=e.deltaX;V.oy-=e.deltaY}drawMain()},{passive:false});
cv.addEventListener('pointerdown',async e=>{
  const[ix,iy,sx,sy]=toImg(e);cv.setPointerCapture(e.pointerId);
  if(P.tab==='comp')return compDown(e,sx,sy);
  const s=curSrc();if(!s||P.tab!=='src')return;
  if(e.button===1||e.altKey||spaceDown){drag={pan:1,x:e.clientX,y:e.clientY,ox:V.ox,oy:V.oy};return}
  const r=await rt(s);
  if(P.mode==='fix'){const W0=r.img.width,H0=r.img.height;let best=-1,bd=14;
    s.corners.forEach(([a,b],i)=>{const d=Math.hypot(V.ox+a*W0*V.s-sx,V.oy+b*H0*V.s-sy);if(d<bd){bd=d;best=i}});
    drag=best>=0?{corner:best}:{pan:1,x:e.clientX,y:e.clientY,ox:V.ox,oy:V.oy};return}
  drag={sel:1,x0:sx,y0:sy,ix,iy,rect:null};
});
cv.addEventListener('pointermove',async e=>{
  const[ix,iy,sx,sy]=toImg(e);
  if(P.tab==='comp')return compMove(e);
  const s=curSrc();if(!s)return;
  if(!drag){if(P.mode==='asg'&&P.tab==='src'){const r=RT.get(s.id),p=r&&r.proc;if(!p)return;const h=p.shapes.findIndex(b=>ix>=b[0]-2&&ix<=b[2]+2&&iy>=b[1]-2&&iy<=b[3]+2);if(h!==hover){hover=h;drawMain()}}return}
  if(drag.pan){V.ox=drag.ox+e.clientX-drag.x;V.oy=drag.oy+e.clientY-drag.y;drawMain();return}
  if(drag.corner!=null){const r=RT.get(s.id);s.corners[drag.corner]=[Math.min(1,Math.max(0,ix/r.img.width)),Math.min(1,Math.max(0,iy/r.img.height))];drawMain();return}
  if(drag.sel){if(Math.hypot(sx-drag.x0,sy-drag.y0)>4)drag.rect=[drag.x0,drag.y0,sx,sy];if(drag.rect)drawMain()}
});
cv.addEventListener('pointerup',async e=>{
  const d=drag;drag=null;if(!d)return;if(P.tab==='comp')return compUp();
  const s=curSrc();if(!s)return;
  if(d.corner!=null){GC.clear();changed();return}
  if(!d.sel)return;const p=await proc(s),[ix,iy]=toImg(e);
  let box=null;
  if(d.rect){const a=[Math.min(d.ix,ix),Math.min(d.iy,iy),Math.max(d.ix,ix),Math.max(d.iy,iy)].map(Math.round);box=tight(p,a);if(!box){drawMain();return}}
  else{const ag=assignedIn(s.id,p).find(a=>ix>=a.b[0]&&ix<=a.b[2]&&iy>=a.b[1]&&iy<=a.b[3]);
    if(ag){P.sel=ag.ch;VS[ag.ch]=ag.vi;fillSet();drawGrid();drawMain();return}
    box=p.shapes.find(b=>ix>=b[0]-2&&ix<=b[2]+2&&iy>=b[1]-2&&iy<=b[3]+2);if(!box){drawMain();return}}
  assign(s,p,box);
});
function tight(p,a){let x0=1e9,y0=1e9,x1=-1,y1=-1;for(let y=Math.max(0,a[1]);y<Math.min(p.H,a[3]);y++)for(let x=Math.max(0,a[0]);x<Math.min(p.W,a[2]);x++)if(p.bin[y*p.W+x]){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}return x1<0?null:[x0,y0,x1+1,y1+1]}
function assign(s,p,b){
  const ch=P.sel;if(!ch){notice('scegli prima una lettera a sinistra');return}
  const g={s:s.id,box:[b[0]/p.W,b[1]/p.H,b[2]/p.W,b[3]/p.H],dy:0,lsb:0,rsb:0};
  if(P.addVar&&P.glyphs[ch]&&P.glyphs[ch].length){P.glyphs[ch].push(g);VS[ch]=P.glyphs[ch].length-1}else{P.glyphs[ch]=[g];VS[ch]=0}
  notice('«'+ch+'» assegnata'+(P.glyphs[ch].length>1?' · variante '+P.glyphs[ch].length:''));
  if(!P.addVar){const i=CHARS.indexOf(ch);for(let k=1;k<=CHARS.length;k++){const c=CHARS[(i+k)%CHARS.length];if(!P.glyphs[c]||!P.glyphs[c].length){P.sel=c;break}}}
  fillSet();drawMain();soon();changed();
}
let spaceDown=false;
addEventListener('keydown',e=>{if(S.page!=='cus')return;const t=e.target;if(t&&(t.tagName==='INPUT'||t.tagName==='TEXTAREA'||t.tagName==='SELECT'))return;
  if(e.key===' '){spaceDown=true;e.preventDefault();return}
  if(e.metaKey||e.ctrlKey||e.altKey)return;
  if(P.tab==='comp'){const c=P.comp.cells[P.comp.cur],d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];if(c&&d){e.preventDefault();const s=e.shiftKey?10:1;c.x+=d[0]*s;c.y+=d[1]*s;fillComp();drawMain();changed()}return}
  if(e.key.length===1&&e.key!==' '){P.sel=e.key;fillSet();drawGrid();drawMain();e.preventDefault()}});
addEventListener('keyup',e=>{if(e.key===' ')spaceDown=false});

/* Componi: trascinare le celle */
function compHit(sx,sy){const C=P.comp,v=V.comp;if(!v)return -1;for(let i=C.cells.length-1;i>=0;i--){const c=C.cells[i],b=v.boxes[i];if(!b)continue;const px=(sx-v.X)/v.k,py=(sy-v.Y)/v.k,a=-c.rot*Math.PI/180,dx=px-c.x,dy=py-c.y;
  const u=dx*Math.cos(a)-dy*Math.sin(a),w=dx*Math.sin(a)+dy*Math.cos(a);if(Math.abs(u)<=b.w/2+4&&Math.abs(w)<=b.h/2+4)return i}return -1}
function compDown(e,sx,sy){const i=compHit(sx,sy);if(i<0)return;if(i!==P.comp.cur){P.comp.cur=i;fillComp()}const c=P.comp.cells[i];drag={cell:c,x:e.clientX,y:e.clientY,cx:c.x,cy:c.y};drawMain()}
function compMove(e){if(!drag||!drag.cell)return;const k=V.comp.k;drag.cell.x=Math.round(drag.cx+(e.clientX-drag.x)/k);drag.cell.y=Math.round(drag.cy+(e.clientY-drag.y)/k);fillComp(true);drawMain()}
function compUp(){changed()}

/* ---------- Pannello destro ---------- */
const nf=v=>(+v).toLocaleString('it-IT',{maximumFractionDigits:2});
const UF={thr:v=>v,clean:v=>v+' px',bold:v=>(v>0?'+':'')+v+' px',merge:v=>v+' px',simp:v=>nf(v)+' px',side:nf,space:nf};
const GF={dy:nf,lsb:nf,rsb:nf};
const CF={size:v=>nf(v)+' px',lh:v=>nf(v),ls:v=>nf(v)+' em',x:nf,y:nf,rot:v=>nf(v)+'°'};
const IF={w:v=>v+' px',h:v=>v+' px'};
const curG=()=>{const a=P.glyphs[P.sel];return a&&a.length?a[Math.min(VS[P.sel]||0,a.length-1)]:null};
function fillSet(){
  $('#cuName').value!==P.name&&document.activeElement!==$('#cuName')&&($('#cuName').value=P.name);
  document.querySelectorAll('#cusMain [data-u]').forEach(el=>{const k=el.dataset.u,i=el.querySelector('input');i.value=P.set[k];el.querySelector('.gz-row__value').textContent=UF[k](P.set[k])});
  $('#cuLight').checked=P.set.light;
  const g=curG(),a=P.glyphs[P.sel]||[];$('#cuLetSec').hidden=!g;$('#cuLetHead').textContent='lettera «'+P.sel+'»';
  if(g)document.querySelectorAll('#cusMain [data-g]').forEach(el=>{const k=el.dataset.g,i=el.querySelector('input');i.value=g[k];el.querySelector('.gz-row__value').textContent=GF[k](g[k])});
  $('#cuVarN').textContent=a.length?`variante ${Math.min(VS[P.sel]||0,a.length-1)+1} di ${a.length}`:'—';
  $('#cuSrcN').textContent=P.sources.length?`foto ${P.cur+1} di ${P.sources.length}`:'nessuna foto';
  $('#cuVar').textContent='Variante: '+(P.addVar?'sì':'no');$('#cuVar').setAttribute('aria-pressed',P.addVar);
  document.querySelectorAll('#cuTabs [data-tab]').forEach(b=>b.classList.toggle('on',b.dataset.tab===P.tab));
  document.querySelectorAll('#cuModeW [data-mode]').forEach(b=>b.classList.toggle('on',b.dataset.mode===P.mode));
  $('#cuModeW').hidden=P.tab!=='src';$('#cuPrevW').hidden=P.tab==='comp';
  const comp=P.tab==='comp';$('#cuSetA').hidden=comp;$('#cuFootA').hidden=comp;$('#cuSetB').hidden=!comp;$('#cuFootB').hidden=!comp;$('#cuSetHead').textContent=comp?'Componi':'Impostazioni';
  $('#cuRender').textContent=P.prev.mode==='v'?'Vettoriale':'Raster';
  if(comp)fillComp();
}
function fillComp(posOnly){
  const C=P.comp,c=C.cells[C.cur];
  const set=(k,max)=>{const i=document.querySelector(`[data-cc="${k}"] input`);if(i)i.max=max};set('x',C.w);set('y',C.h);set('size',Math.max(200,Math.round(Math.max(C.w,C.h))));
  document.querySelectorAll('#cusMain [data-cc]').forEach(el=>{const k=el.dataset.cc;if(posOnly&&k!=='x'&&k!=='y')return;const i=el.querySelector('input');i.value=c?c[k]:0;el.querySelector('.gz-row__value').textContent=c?CF[k](c[k]):''});
  if(posOnly)return;
  document.querySelectorAll('#cusMain [data-ci]').forEach(el=>{const k=el.dataset.ci,i=el.querySelector('input');i.value=C[k];el.querySelector('.gz-row__value').textContent=IF[k](C[k])});
  $('#ccList').innerHTML=C.cells.map((c,i)=>`<button class="lc-row${i===C.cur?' sel':''}" data-i="${i}"><span>${esc(String(c.text).replace(/\n/g,' / ')||'—')}</span><span></span><span>${nf(c.size)}</span><span>${nf(c.rot)}°</span></button>`).join('');
  if(c){if(document.activeElement!==$('#ccText'))$('#ccText').value=c.text;$('#ccDir').value=c.dir;$('#ccAlign').value=c.align;
    const v=c.dir==='v',o=$('#ccAlign').options;o[0].text=v?'In alto':'A sinistra';o[2].text=v?'In basso':'A destra'}
  $('#ccColor').value=C.color;$('#ccMode').value=C.mode;$('#ccBg').value=C.bg;
}
const bindF=(sel,attr,get,fmt,on)=>document.querySelectorAll(sel).forEach(el=>{const k=el.dataset[attr],i=el.querySelector('input');
  i.addEventListener('input',()=>{const o=get();if(!o)return;o[k]=+i.value;el.querySelector('.gz-row__value').textContent=fmt[k](o[k]);on(k)})});
let procT=0;
bindF('#cusMain [data-u]','u',()=>P.set,UF,k=>{if(k==='simp'||k==='side'||k==='space'){soon();changed();return}clearTimeout(procT);procT=setTimeout(()=>{GC.clear();drawMain();soon()},150);changed()});
bindF('#cusMain [data-g]','g',curG,GF,()=>{soon();changed()});
bindF('#cusMain [data-cc]','cc',()=>P.comp.cells[P.comp.cur],CF,()=>{drawMain();changed()});
bindF('#cusMain [data-ci]','ci',()=>P.comp,IF,()=>{fillComp();drawMain();changed()});
$('#cuLight').addEventListener('change',e=>{P.set.light=e.target.checked;GC.clear();drawMain();soon();changed()});
$('#cuName').addEventListener('input',e=>{P.name=e.target.value;changed()});
$('#cuProj').addEventListener('change',async e=>{const all=await dbAll(),r=all.find(x=>x.id===e.target.value);if(r){clearTimeout(pt);await openProject(r)}});
$('#cuNewP').addEventListener('click',async()=>{clearTimeout(pt);await persistNow();await openProject(defP());changed(true);notice('nuovo progetto')});
$('#cuDelP').addEventListener('click',async()=>{if(!confirmDel)return armDel();confirmDel=false;$('#cuDelP').textContent='Elimina';const id=P.id;clearTimeout(pt);await dbDel(id);unregisterFont(id);
  const all=await dbAll();all.sort((a,b)=>(b.updated||0)-(a.updated||0));await openProject(all[0]||defP());if(!all[0])changed(true);notice('progetto eliminato')});
let confirmDel=false,cdT=0;function armDel(){confirmDel=true;$('#cuDelP').textContent='Elimina davvero?';clearTimeout(cdT);cdT=setTimeout(()=>{confirmDel=false;$('#cuDelP').textContent='Elimina'},3000)}
const persistNow=()=>{clearTimeout(pt);return persist()};
$('#cuAdd').addEventListener('click',()=>$('#cuFile').click());
$('#cuFile').addEventListener('change',async e=>{const fs=[...e.target.files];e.target.value='';let n=0;
  for(const f of fs){if(!/^image\//.test(f.type))continue;try{const c=await blobToCanvas(f,3000),blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.92));
    const s={id:uid('s'),blob,rot:0,corners:[[0,0],[1,0],[1,1],[0,1]]};P.sources.push(s);RT.set(s.id,{base:c});n++}catch(err){notice('non riesco a leggere '+f.name)}}
  if(!n)return;P.cur=P.sources.length-1;P.tab='src';P.mode='fix';fitPending=true;fillSet();drawMain();changed();notice(n===1?'foto aggiunta: sistema i 4 angoli, poi Assegna':n+' foto aggiunte')});
$('#cuRot').addEventListener('click',()=>{const s=curSrc();if(!s)return;s.rot=((s.rot||0)+1)%4;s.corners=[[0,0],[1,0],[1,1],[0,1]];fitPending=true;GC.clear();drawMain();soon();changed()});
$('#cuDelS').addEventListener('click',()=>{const s=curSrc();if(!s)return;for(const ch of Object.keys(P.glyphs)){P.glyphs[ch]=P.glyphs[ch].filter(g=>g.s!==s.id);if(!P.glyphs[ch].length)delete P.glyphs[ch]}
  P.sources.splice(P.cur,1);RT.delete(s.id);P.cur=Math.max(0,Math.min(P.cur,P.sources.length-1));fitPending=true;fillSet();drawMain();soon();changed()});
$('#cuPrevS').addEventListener('click',()=>{if(P.sources.length<2)return;P.cur=(P.cur+P.sources.length-1)%P.sources.length;fitPending=true;fillSet();drawMain();changed()});
$('#cuNextS').addEventListener('click',()=>{if(P.sources.length<2)return;P.cur=(P.cur+1)%P.sources.length;fitPending=true;fillSet();drawMain();changed()});
$('#cuTabs').addEventListener('click',e=>{const b=e.target.closest('[data-tab]');if(!b)return;P.tab=b.dataset.tab;fillSet();drawMain();drawPrev();changed()});
$('#cuModeW').addEventListener('click',e=>{const b=e.target.closest('[data-mode]');if(!b)return;P.mode=b.dataset.mode;fitPending=true;fillSet();drawMain();changed()});
$('#cuGrid').addEventListener('click',e=>{const b=e.target.closest('.cu-cell');if(!b)return;P.sel=b.dataset.c;fillSet();drawGrid();drawMain();if(PF.narrow()&&P.tab==='src')PF.setView('main')});
$('#cuVar').addEventListener('click',()=>{P.addVar=!P.addVar;fillSet();changed()});
$('#cuDelG').addEventListener('click',()=>{const a=P.glyphs[P.sel];if(!a||!a.length)return;a.splice(Math.min(VS[P.sel]||0,a.length-1),1);if(!a.length)delete P.glyphs[P.sel];VS[P.sel]=0;fillSet();drawMain();soon();changed();notice('«'+P.sel+'» tolta')});
$('#cuVarP').addEventListener('click',()=>{const a=P.glyphs[P.sel];if(!a||a.length<2)return;VS[P.sel]=((VS[P.sel]||0)+a.length-1)%a.length;fillSet();drawGrid();drawMain()});
$('#cuVarNx').addEventListener('click',()=>{const a=P.glyphs[P.sel];if(!a||a.length<2)return;VS[P.sel]=((VS[P.sel]||0)+1)%a.length;fillSet();drawGrid();drawMain()});
$('#cuPrevText').addEventListener('input',e=>{P.prev.text=e.target.value;drawPrev();changed()});
$('#cuRender').addEventListener('click',()=>{P.prev.mode=P.prev.mode==='v'?'r':'v';fillSet();drawPrev();changed()});
$('#cuTtf').addEventListener('click',async()=>{if(!Object.keys(P.glyphs).length){notice('assegna prima qualche lettera');return}const t=await makeTTF();download(new Blob([t],{type:'font/ttf'}),fname()+'.ttf');notice('salvato '+fname()+'.ttf')});
$('#cuZip').addEventListener('click',saveZip);
$('#cuOpen').addEventListener('click',()=>$('#cuZipIn').click());
$('#cuZipIn').addEventListener('change',e=>{const f=e.target.files[0];e.target.value='';if(f)openZip(f)});
/* Componi */
$('#ccList').addEventListener('click',e=>{const b=e.target.closest('.lc-row');if(!b)return;P.comp.cur=+b.dataset.i;fillComp();drawMain()});
let ct=0;$('#ccText').addEventListener('input',e=>{const c=P.comp.cells[P.comp.cur];if(!c)return;c.text=e.target.value;clearTimeout(ct);ct=setTimeout(()=>{drawMain();fillComp();changed()},40)});
$('#ccDir').addEventListener('change',e=>{const c=P.comp.cells[P.comp.cur];if(!c)return;c.dir=e.target.value;fillComp();drawMain();changed()});
$('#ccAlign').addEventListener('change',e=>{const c=P.comp.cells[P.comp.cur];if(!c)return;c.align=e.target.value;drawMain();changed()});
$('#ccColor').addEventListener('input',e=>{P.comp.color=e.target.value;drawMain();changed()});
$('#ccMode').addEventListener('change',e=>{P.comp.mode=e.target.value;drawMain();changed()});
$('#ccBg').addEventListener('change',e=>{P.comp.bg=e.target.value;drawMain();changed()});
$('#ccNew').addEventListener('click',()=>{const C=P.comp,c=C.cells[C.cur];C.cells.push({text:'Testo',size:c?c.size:160,x:Math.round(C.w/2),y:Math.round(C.h/2),rot:0,align:'c',dir:'h',lh:1.2,ls:0});C.cur=C.cells.length-1;fillComp();drawMain();changed();$('#ccText').focus();$('#ccText').select()});
$('#ccDel').addEventListener('click',()=>{const C=P.comp;if(!C.cells.length)return;C.cells.splice(C.cur,1);C.cur=Math.max(0,Math.min(C.cur,C.cells.length-1));fillComp();drawMain();changed()});
$('#ccPng').addEventListener('click',()=>{const C=P.comp;if(C.w*C.h>16.7e6){notice('immagine troppo grande');return}if(!Object.keys(DATA).length){notice('assegna prima qualche lettera');return}
  const c=mk(C.w,C.h),x=c.getContext('2d');renderCells(x,C.cells,C.w,C.h,C.mode,C.color);
  c.toBlob(b=>{const n=`${fname()}-${C.w}x${C.h}.png`;download(b,n);notice('salvato '+n)},'image/png')});

new ResizeObserver(()=>{if(S.page==='cus'){drawMain();drawPrev()}}).observe(view);
new ResizeObserver(()=>{if(S.page==='cus')drawPrev()}).observe($('#cuPrevBox'));
new MutationObserver(()=>{if(S.page==='cus'){for(const r of RT.values())r.disp=null;drawGrid();drawMain();drawPrev()}}).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});

function show(){$('#cuPrevText').value=P.prev.text;fillSet();drawGrid();drawMain();refreshData()}
let ready=false;
async function init(){
  const all=await dbAll();all.sort((a,b)=>(b.updated||0)-(a.updated||0));
  for(const r of all)if(r.ttf&&Object.keys(r.glyphs||{}).length)registerFont(r.id,r.name||'Mio font',r.ttf);
  const last=all.find(r=>r.id===S.cuLast)||all[0];
  if(last)await openProject(last);else{await refreshProjects();if(S.page==='cus')show()}
  ready=true;
}
window.CU={show:()=>{if(ready)show()},_:{get P(){return P},assignBox:async(i,b)=>{const s=P.sources[i],p=await proc(s);assign(s,p,b)},proc:()=>proc(curSrc()),makeTTF,refreshData,persistNow}};
init();
})();
