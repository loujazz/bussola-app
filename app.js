// ══════════════════════════
// POI
// ══════════════════════════
const COLORS = { vetta:"#e74c3c", passo:"#3498db", rifugio:"#9b59b6", altro:"#f39c12" };
let pois=[], selectedId=null, addingMode=false, editingId=null, nextId=1;
let lines=[], nextLineId=1, linkingFrom=null;
let imgNaturalW=900, imgNaturalH=900;

// Persistenza punti e linee nel browser
const STORAGE_KEY="bussola_stato_v1";
function saveState(){
  try{ localStorage.setItem(STORAGE_KEY,JSON.stringify({pois,lines})); }catch(e){}
}
function loadState(){
  try{
    const d=JSON.parse(localStorage.getItem(STORAGE_KEY)||"null");
    if(!d||!Array.isArray(d.pois)) return false;
    pois=d.pois;
    lines=Array.isArray(d.lines)?d.lines:[];
    nextId=Math.max(0,...pois.map(p=>parseInt(String(p.id).replace("poi_",""))||0))+1;
    nextLineId=Math.max(0,...lines.map(l=>parseInt(String(l.id).replace("line_",""))||0))+1;
    return pois.length>0;
  }catch(e){ return false; }
}
// Evita che nomi/descrizioni vengano interpretati come HTML
function esc(s){
  return String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}

const mapWrap   = document.getElementById("map-wrap");
const mapImg    = document.getElementById("map-img");
const poiSvg    = document.getElementById("poi-svg");
const tooltip   = document.getElementById("tooltip");
const editor    = document.getElementById("editor");
const emptyMsg  = document.getElementById("empty-msg");
const statusbar = document.getElementById("statusbar");

mapImg.onload = () => { imgNaturalW=mapImg.naturalWidth; imgNaturalH=mapImg.naturalHeight; };

function svgToRel(svgX,svgY){
  const r=mapWrap.getBoundingClientRect();
  const ir=imgNaturalW/imgNaturalH, wr=r.width/r.height;
  let iw,ih,ox=0,oy=0;
  if(ir>wr){iw=r.width;ih=r.width/ir;oy=(r.height-ih)/2;}
  else{ih=r.height;iw=r.height*ir;ox=(r.width-iw)/2;}
  return {rx:(svgX-ox)/iw, ry:(svgY-oy)/ih};
}
function relToSvg(rx,ry){
  const r=mapWrap.getBoundingClientRect();
  const ir=imgNaturalW/imgNaturalH, wr=r.width/r.height;
  let iw,ih,ox=0,oy=0;
  if(ir>wr){iw=r.width;ih=r.width/ir;oy=(r.height-ih)/2;}
  else{ih=r.height;iw=r.height*ir;ox=(r.width-iw)/2;}
  return {x:ox+rx*iw, y:oy+ry*ih};
}

function toggleAdd(){
  addingMode=!addingMode;
  document.getElementById("btn-add").classList.toggle("active",addingMode);
  mapWrap.classList.toggle("adding",addingMode);
  setStatus(addingMode?"Clicca sulla carta per posizionare un punto":"Pronto");
}

mapWrap.addEventListener("click",(e)=>{
  if(!addingMode) return;
  if(e.target.closest("#compass-wrap")) return;
  const rect=mapWrap.getBoundingClientRect();
  const rel=svgToRel(e.clientX-rect.left,e.clientY-rect.top);
  if(rel.rx<0||rel.rx>1||rel.ry<0||rel.ry>1) return;
  const id="poi_"+nextId++;
  pois.push({id,name:"Nuovo punto",value:"",type:"vetta",desc:"",rx:rel.rx,ry:rel.ry});
  renderAll(); selectPoi(id); openEditor(id);
  addingMode=false;
  document.getElementById("btn-add").classList.remove("active");
  mapWrap.classList.remove("adding");
  setStatus("Punto aggiunto — compila i dati nel pannello");
});

function renderLines(){
  poiSvg.querySelectorAll("[data-line]").forEach(el=>el.remove());
  lines.forEach(l=>{
    const p1=pois.find(p=>p.id===l.from),p2=pois.find(p=>p.id===l.to);
    if(!p1||!p2)return;
    const {x:x1,y:y1}=relToSvg(p1.rx,p1.ry);
    const {x:x2,y:y2}=relToSvg(p2.rx,p2.ry);
    const ln=document.createElementNS("http://www.w3.org/2000/svg","line");
    ln.setAttribute("x1",x1);ln.setAttribute("y1",y1);ln.setAttribute("x2",x2);ln.setAttribute("y2",y2);
    ln.setAttribute("stroke","#1976d2");ln.setAttribute("stroke-width","2");
    ln.setAttribute("stroke-dasharray","6,3");ln.setAttribute("data-line",l.id);
    poiSvg.appendChild(ln);
    const mx=(x1+x2)/2,my=(y1+y2)/2;
    const g=document.createElementNS("http://www.w3.org/2000/svg","g");
    g.setAttribute("data-line",l.id);g.style.cursor="pointer";
    const circ=document.createElementNS("http://www.w3.org/2000/svg","circle");
    circ.setAttribute("cx",mx);circ.setAttribute("cy",my);circ.setAttribute("r","8");
    circ.setAttribute("fill","#e53935");circ.setAttribute("opacity","0.85");
    const xt=document.createElementNS("http://www.w3.org/2000/svg","text");
    xt.setAttribute("x",mx);xt.setAttribute("y",my+1);xt.setAttribute("text-anchor","middle");
    xt.setAttribute("dominant-baseline","middle");xt.setAttribute("font-size","10");
    xt.setAttribute("fill","#fff");xt.textContent="×";
    g.appendChild(circ);g.appendChild(xt);
    g.addEventListener("click",(e)=>{e.stopPropagation();deleteLine(l.id);});
    poiSvg.appendChild(g);
  });
}
function deleteLine(id){lines=lines.filter(l=>l.id!==id);renderAll();}

function renderAll(){
  Array.from(poiSvg.children).forEach(el=>{if(el.tagName!=="defs")el.remove();});
  emptyMsg.style.display=pois.length===0?"block":"none";
  const scroll=document.getElementById("poi-scroll");
  Array.from(scroll.querySelectorAll(".poi-card")).forEach(el=>el.remove());
  renderLines();
  pois.forEach(p=>{renderPoiSvg(p);renderPoiCard(p);});
  saveState();
  if(panoramaMode) requestPanorama();
}

function renderPoiSvg(p){
  const {x,y}=relToSvg(p.rx,p.ry);
  const color=COLORS[p.type]||"#f39c12";
  const isSel=p.id===selectedId;
  const g=document.createElementNS("http://www.w3.org/2000/svg","g");
  g.setAttribute("data-id",p.id); g.style.filter="url(#sh)"; g.style.cursor="pointer";
  let shape;
  if(p.type==="vetta"){shape=document.createElementNS("http://www.w3.org/2000/svg","polygon");shape.setAttribute("points",x+","+(y-14)+" "+(x-9)+","+(y+5)+" "+(x+9)+","+(y+5));}
  else if(p.type==="passo"){shape=document.createElementNS("http://www.w3.org/2000/svg","circle");shape.setAttribute("cx",x);shape.setAttribute("cy",y);shape.setAttribute("r","9");}
  else if(p.type==="rifugio"){shape=document.createElementNS("http://www.w3.org/2000/svg","rect");shape.setAttribute("x",x-8);shape.setAttribute("y",y-8);shape.setAttribute("width","16");shape.setAttribute("height","16");shape.setAttribute("rx","2");}
  else{shape=document.createElementNS("http://www.w3.org/2000/svg","polygon");shape.setAttribute("points",x+","+(y-12)+" "+(x+10)+","+y+" "+x+","+(y+12)+" "+(x-10)+","+y);}
  shape.setAttribute("fill",color);
  shape.setAttribute("stroke",isSel?"#fff":"rgba(255,255,255,0.7)");
  shape.setAttribute("stroke-width",isSel?"2.5":"1.5");
  g.appendChild(shape);
  const t=document.createElementNS("http://www.w3.org/2000/svg","text");
  t.setAttribute("x",x+13);t.setAttribute("y",y+4);
  t.setAttribute("font-size","11");t.setAttribute("fill","#111");
  t.setAttribute("stroke","#fff");t.setAttribute("stroke-width","3");t.setAttribute("paint-order","stroke");
  t.setAttribute("font-family","Segoe UI,sans-serif");t.textContent=p.name;
  g.appendChild(t);
  let dragging=false,dsx,dsy;
  g.addEventListener("mousedown",(e)=>{
    if(addingMode)return; e.stopPropagation(); dragging=false; dsx=e.clientX; dsy=e.clientY;
    const onMove=(ev)=>{
      if(Math.abs(ev.clientX-dsx)>3||Math.abs(ev.clientY-dsy)>3) dragging=true;
      if(!dragging)return;
      const rect=mapWrap.getBoundingClientRect();
      const rel=svgToRel(ev.clientX-rect.left,ev.clientY-rect.top);
      if(rel.rx<0||rel.rx>1||rel.ry<0||rel.ry>1)return;
      p.rx=rel.rx;p.ry=rel.ry;renderAll();
    };
    const onUp=()=>{
      document.removeEventListener("mousemove",onMove);
      document.removeEventListener("mouseup",onUp);
      if(!dragging) selectPoi(p.id);
    };
    document.addEventListener("mousemove",onMove);
    document.addEventListener("mouseup",onUp);
  });
  g.addEventListener("mouseenter",(e)=>{tooltip.style.display="block";tooltip.innerHTML="<b>"+esc(p.name)+"</b>"+(p.value?" &mdash; "+esc(p.value):"");posTooltip(e);});
  g.addEventListener("mousemove",posTooltip);
  g.addEventListener("mouseleave",()=>{tooltip.style.display="none";});
  poiSvg.appendChild(g);
}

function posTooltip(e){const r=mapWrap.getBoundingClientRect();tooltip.style.left=(e.clientX-r.left+14)+"px";tooltip.style.top=(e.clientY-r.top-28)+"px";}

function renderPoiCard(p){
  const scroll=document.getElementById("poi-scroll");
  const color=COLORS[p.type]||"#f39c12";
  const card=document.createElement("div");
  card.className="poi-card"+(p.id===selectedId?" selected":"");
  card.dataset.id=p.id;
  const type=COLORS[p.type]?p.type:"altro";  // solo tipi noti finiscono nella classe CSS
  card.innerHTML=
    "<div class='poi-card-header'>"+
      "<span class='poi-dot t-"+type+"' style='background:"+color+"'></span>"+
      "<div class='poi-card-text'>"+
        "<div class='poi-card-name'>"+esc(p.name)+"</div>"+
        (p.value?"<div class='poi-card-value'>"+esc(p.value)+"</div>":"")+
      "</div>"+
      "<button class='poi-card-link icon-btn sm' title='Collega a un altro punto'><svg class='i'><use href='#i-link'/></svg></button>"+
      "<button class='poi-card-del icon-btn sm' title='Elimina punto'><svg class='i'><use href='#i-x'/></svg></button>"+
    "</div>"+
    (p.desc?"<div class='poi-card-desc'>"+esc(p.desc)+"</div>":"");
  card.querySelector(".poi-card-link").addEventListener("click",(e)=>{e.stopPropagation();startLink(p.id);});
  card.querySelector(".poi-card-del").addEventListener("click",(e)=>{e.stopPropagation();deletePoi(p.id);});
  card.addEventListener("click",()=>{selectPoi(p.id);openEditor(p.id);});
  scroll.appendChild(card);
}

function startLink(id){linkingFrom=id;setStatus("Clicca un secondo punto per collegarlo…");}
function selectPoi(id){
  if(linkingFrom!==null&&linkingFrom!==id){
    lines.push({id:"line_"+nextLineId++,from:linkingFrom,to:id});
    linkingFrom=null;renderAll();setStatus("Collegamento creato");return;
  }
  linkingFrom=null;selectedId=id;renderAll();
  const c=document.querySelector(".poi-card[data-id='"+id+"']");if(c)c.scrollIntoView({block:"nearest"});
}
function openEditor(id){editingId=id;const p=pois.find(x=>x.id===id);if(!p)return;document.getElementById("ed-name").value=p.name||"";document.getElementById("ed-value").value=p.value||"";document.getElementById("ed-type").value=p.type||"vetta";document.getElementById("ed-desc").value=p.desc||"";editor.classList.add("visible");}
function savePoi(){const p=pois.find(x=>x.id===editingId);if(!p)return;p.name=document.getElementById("ed-name").value.trim()||"Senza nome";p.value=document.getElementById("ed-value").value.trim();p.type=document.getElementById("ed-type").value;p.desc=document.getElementById("ed-desc").value.trim();renderAll();setStatus("Salvato: "+p.name);}
function deletePoi(id){pois=pois.filter(p=>p.id!==id);lines=lines.filter(l=>l.from!==id&&l.to!==id);if(selectedId===id){selectedId=null;editingId=null;editor.classList.remove("visible");}renderAll();setStatus("Punto eliminato");}
function exportJSON(){if(!pois.length){setStatus("Nessun punto");return;}const b=new Blob([JSON.stringify(pois,null,2)],{type:"application/json"});const u=URL.createObjectURL(b);const a=document.createElement("a");a.href=u;a.download="punti_carta.json";a.click();URL.revokeObjectURL(u);setStatus("Esportati "+pois.length+" punti");}
function importJSON(e){const f=e.target.files[0];if(!f)return;const r=new FileReader();r.onload=(ev)=>{try{const d=JSON.parse(ev.target.result);if(!Array.isArray(d))throw 0;pois=d;lines=[];nextId=Math.max(...pois.map(p=>parseInt(p.id.replace("poi_",""))||0),0)+1;renderAll();setStatus("Importati "+pois.length+" punti");}catch{setStatus("Errore: JSON non valido");}};r.readAsText(f);e.target.value="";}
function loadMapImage(e){
  const f=e.target.files[0]; if(!f) return;
  const reader=new FileReader();
  reader.onload=(ev)=>{
    const img=new Image();
    img.onload=()=>{
      const cv=document.createElement("canvas");
      cv.width=900; cv.height=900;
      const ctx=cv.getContext("2d");
      ctx.drawImage(img,0,0,900,900);
      const dataUrl=cv.toDataURL("image/png");
      document.getElementById("map-img").src=dataUrl;
      if(pois.length>0){
        if(confirm("Vuoi mantenere i punti esistenti?\n(Le coordinate relative restano invariate, ma potrebbero non corrispondere alla nuova mappa)")){
          setStatus("Mappa aggiornata — punti mantenuti");
        } else {
          pois=[]; lines=[]; selectedId=null; nextId=1;
          renderAll();
          setStatus("Mappa aggiornata — punti azzerati");
        }
      } else {
        setStatus("Mappa caricata e ridimensionata a 900×900");
      }
    };
    img.src=ev.target.result;
  };
  reader.readAsDataURL(f);
  e.target.value="";
}

function setStatus(m){statusbar.textContent=m;}
function switchTab(t){
  document.querySelectorAll(".tab").forEach((el,i)=>el.classList.toggle("active",(i===0&&t==="poi")||(i===1&&t==="compass")));
  document.getElementById("tab-poi").classList.toggle("active",t==="poi");
  document.getElementById("tab-compass").classList.toggle("active",t==="compass");
}
window.addEventListener("resize",()=>{renderAll(); if(panoramaMode){resizePanorama();drawPanorama();}});

// ══════════════════════════
// BUSSOLA
// ══════════════════════════
let panoramaMode = false;
let compassVisible = false;
let bezelAngle = 0;   // rotazione propria della ghiera (relativa al corpo)
let bodyAngle  = 0;   // rotazione del corpo
let compassX   = 20;
let compassY   = 20;

const compassWrap = document.getElementById("compass-wrap");
const bodyGroup   = document.getElementById("body-group");
const bezelGroup  = document.getElementById("bezel-group");
// needleGroup non ha mai transform

const CX = 80, CY = 170;  // centro ghiera nel SVG

// ══════════════════════════
// PANORAMA
// Il paesaggio è descritto in gradi di azimut (0–360) e si chiude su se stesso:
// ruotando non ci sono giunture. La vista mostra 90° (FOV) centrati su bodyAngle.
// ══════════════════════════
const PEAKS = [
  {az:25,h:0.65,w:18},{az:60,h:0.35,w:13},{az:95,h:0.55,w:20},
  {az:135,h:0.75,w:23},{az:170,h:0.40,w:14},{az:200,h:0.58,w:16},
  {az:240,h:0.80,w:25},{az:278,h:0.45,w:15},{az:315,h:0.62,w:19},
  {az:348,h:0.50,w:17},
];
function heightAt(deg){
  let h=0;
  for(const p of PEAKS){
    let d=Math.abs(deg-p.az)%360; if(d>180) d=360-d;
    h=Math.max(h, p.h*Math.exp(-(d*d)/(2*p.w*p.w)));
  }
  return h;
}

const PANO_FONT='system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const PANO_N=1440;                 // campioni per giro (4 per grado)
const SUN={az:135, y:0.15};        // sole fisso a Sud-Est: aiuta a orientarsi

function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}

// Rumore periodico: onde con un numero intero di cicli per giro → si richiude a 360°.
// "ridged" usa |sin| per creste aguzze.
function periodicNoise(seed,kMin,kMax,rough,ridged){
  const rnd=mulberry32(seed), arr=new Float32Array(PANO_N), waves=[];
  for(let k=kMin;k<=kMax;k++) waves.push({k,a:Math.pow(k,-rough),p:rnd()*Math.PI*2});
  let max=0;
  for(let i=0;i<PANO_N;i++){
    const t=i/PANO_N*Math.PI*2; let v=0;
    for(const w of waves){const s=Math.sin(w.k*t+w.p); v+=w.a*(ridged?(0.5-Math.abs(s)):s);}
    arr[i]=v; if(Math.abs(v)>max) max=Math.abs(v);
  }
  for(let i=0;i<PANO_N;i++) arr[i]/=max||1;
  return arr;
}
function sampleArr(arr,deg){
  const f=(((deg%360)+360)%360)/360*PANO_N, i=Math.floor(f), t=f-i;
  return arr[i%PANO_N]*(1-t)+arr[(i+1)%PANO_N]*t;
}

let PANO=null;   // modello del paesaggio, costruito una volta sola
function buildPanorama(){
  const n=periodicNoise;
  const farBase=n(11,2,7,1.0,false),  farDet=n(12,8,140,1.1,true);
  const mainDet=n(21,6,160,1.05,true);
  const midBase=n(31,3,10,1.0,false), midDet=n(32,10,120,1.2,false);
  const nearBase=n(41,4,14,1.0,false),nearDet=n(42,14,90,1.3,false);
  const forest=n(51,3,12,1.0,false),  snowN=n(61,10,80,1.0,false);
  // base: abbassamento rispetto all'orizzonte (frazione di H); rise: altezza (frazione di MAXH)
  const layers=[
    {base:0,    rise:0.62, top:"#aebfcd", bottom:"#c3cfd8", snow:0.50, shade:0.14,
     h:a=>0.42+0.22*sampleArr(farBase,a)+0.10*sampleArr(farDet,a),
     shape:a=>0.22*sampleArr(farBase,a)},
    {base:0,    rise:1.00, top:"#62788b", bottom:"#7d8f9d", snow:0.56, shade:0.30, main:true,
     h:a=>heightAt(a)*(1+0.10*sampleArr(mainDet,a))+0.03*sampleArr(mainDet,a+90)+0.08,
     shape:heightAt},
    {base:0.035,rise:0.42, top:"#59735f", bottom:"#6b826c", haze:true,
     h:a=>0.30+0.25*sampleArr(midBase,a)+0.07*sampleArr(midDet,a)},
    {base:0.10, rise:0.30, top:"#3d5f3b", bottom:"#4d6f41", trees:true,
     h:a=>0.30+0.28*sampleArr(nearBase,a)+0.06*sampleArr(nearDet,a)},
    {base:0.215,rise:0.12, top:"#6f9a49", bottom:"#4f7735",
     h:a=>0.50+0.35*sampleArr(nearBase,a+137)+0.15*sampleArr(nearDet,a+40)},
  ];
  // Alberi: macchie di bosco sulle colline vicine
  const rnd=mulberry32(77), trees=[];
  for(let a=0;a<360;a+=0.32){
    const aa=a+rnd()*0.3;
    if(sampleArr(forest,aa)>-0.15) trees.push({a:aa, dy:rnd(), s:0.6+rnd()*0.6, shade:rnd()});
  }
  // Nuvole
  const clouds=[];
  for(let i=0;i<9;i++) clouds.push({a:i*40+rnd()*25, y:0.06+rnd()*0.18, w:0.06+rnd()*0.08, blobs:
    Array.from({length:5},()=>({dx:(rnd()-0.5)*1.6, dy:(rnd()-0.5)*0.35, r:0.35+rnd()*0.4}))});
  return {layers, trees, clouds, snowN};
}

function resizePanorama(){
  const cv=document.getElementById("panorama-canvas");
  const r=mapWrap.getBoundingClientRect();
  const dpr=window.devicePixelRatio||1;   // nitido anche su schermi ad alta densità
  cv.width=Math.round(r.width*dpr); cv.height=Math.round(r.height*dpr);
  cv.dataset.dpr=dpr;
}

// Durante il trascinamento arrivano molti eventi: si ridisegna al massimo una volta per fotogramma
let panoFrame=0;
function requestPanorama(){
  if(panoFrame) return;
  panoFrame=requestAnimationFrame(()=>{ panoFrame=0; drawPanorama(); });
}

function drawPanorama(){
  const cv=document.getElementById("panorama-canvas");
  if(!cv||!panoramaMode) return;
  if(!PANO) PANO=buildPanorama();
  const ctx=cv.getContext("2d");
  const dpr=parseFloat(cv.dataset.dpr)||1;
  ctx.setTransform(dpr,0,0,dpr,0,0);       // da qui si disegna in pixel CSS
  const W=cv.width/dpr, H=cv.height/dpr;
  const FOV=90;
  const vDir=((bodyAngle%360)+360)%360;
  const HRZ=H*0.65, MAXH=H*0.52;
  const angAt=x=>vDir-FOV/2+(x/W)*FOV;
  const xAt=az=>W/2+((((az-vDir+540)%360)-180)/FOV)*W;   // azimut → x (può uscire dallo schermo)
  const sc=Math.min(W,H)/800;              // scala per dimensioni di sole, nuvole, alberi

  // Cielo
  const sky=ctx.createLinearGradient(0,0,0,HRZ);
  sky.addColorStop(0,"#3f78ad"); sky.addColorStop(0.55,"#94bbd8"); sky.addColorStop(1,"#e9e4d3");
  ctx.fillStyle=sky; ctx.fillRect(0,0,W,H);

  // Sole
  const sx=xAt(SUN.az), sy=H*SUN.y;
  if(sx>-300*sc&&sx<W+300*sc){
    const glow=ctx.createRadialGradient(sx,sy,0,sx,sy,300*sc);
    glow.addColorStop(0,"rgba(255,246,214,0.85)"); glow.addColorStop(0.12,"rgba(255,240,200,0.45)");
    glow.addColorStop(1,"rgba(255,240,200,0)");
    ctx.fillStyle=glow; ctx.fillRect(0,0,W,HRZ+40);
    ctx.fillStyle="#fffbea"; ctx.beginPath(); ctx.arc(sx,sy,17*sc,0,Math.PI*2); ctx.fill();
  }

  // Nuvole
  for(const c of PANO.clouds){
    const cx=xAt(c.a), cw=c.w*W;
    if(cx<-cw*1.5||cx>W+cw*1.5) continue;
    for(const b of c.blobs){
      const bx=cx+b.dx*cw, by=H*c.y+b.dy*cw*0.5, br=b.r*cw;
      ctx.save(); ctx.translate(bx,by); ctx.scale(1,0.45);      // nuvole allungate
      const g=ctx.createRadialGradient(0,0,0,0,0,br);
      g.addColorStop(0,"rgba(255,255,255,0.6)"); g.addColorStop(0.6,"rgba(255,255,255,0.3)"); g.addColorStop(1,"rgba(255,255,255,0)");
      ctx.fillStyle=g; ctx.fillRect(-br,-br,br*2,br*2);
      ctx.restore();
    }
  }

  // Catene montuose e colline, dalla più lontana alla più vicina
  const ridgeOf=[];
  PANO.layers.forEach((L,li)=>{
    const baseY=HRZ+L.base*H;
    const ys=new Float32Array(Math.ceil(W)+1), hs=new Float32Array(ys.length);
    let minY=baseY;
    for(let x=0;x<ys.length;x++){
      const h=L.h(angAt(x)); hs[x]=h; ys[x]=baseY-h*L.rise*MAXH; if(ys[x]<minY) minY=ys[x];
    }
    ridgeOf[li]=ys;

    if(L.haze){   // foschia nelle valli dietro le colline
      const hz=ctx.createLinearGradient(0,HRZ-H*0.12,0,HRZ+H*0.03);
      hz.addColorStop(0,"rgba(233,228,211,0)"); hz.addColorStop(0.7,"rgba(233,228,211,0.55)"); hz.addColorStop(1,"rgba(233,228,211,0.2)");
      ctx.fillStyle=hz; ctx.fillRect(0,HRZ-H*0.12,W,H*0.15);
    }

    ctx.beginPath(); ctx.moveTo(0,H);
    for(let x=0;x<ys.length;x++) ctx.lineTo(x,ys[x]);
    ctx.lineTo(W,H); ctx.closePath();
    const g=ctx.createLinearGradient(0,minY,0,baseY);
    g.addColorStop(0,L.top); g.addColorStop(1,L.bottom);
    ctx.fillStyle=g; ctx.fill();

    if(L.snow){   // neve sopra una quota irregolare
      ctx.beginPath(); ctx.moveTo(0,ys[0]);
      for(let x=0;x<ys.length;x++) ctx.lineTo(x,ys[x]);
      for(let x=ys.length-1;x>=0;x--){
        const line=L.snow+0.05*sampleArr(PANO.snowN,angAt(x));
        const depth=Math.max(0,hs[x]-line)*L.rise*MAXH*0.9;
        ctx.lineTo(x,ys[x]+depth);
      }
      ctx.closePath(); ctx.fillStyle="rgba(244,247,250,0.93)"; ctx.fill();
    }

    if(L.shade){  // versanti al sole più chiari, in ombra più scuri (dalla forma generale)
      if(!PANO.shadeCv) PANO.shadeCv=document.createElement("canvas");
      const sh=PANO.shadeCv;
      if(sh.width!==cv.width||sh.height!==cv.height){ sh.width=cv.width; sh.height=cv.height; }
      const sx2=sh.getContext("2d");
      sx2.setTransform(dpr,0,0,dpr,0,0); sx2.clearRect(0,0,W,H);
      for(const pass of [1,-1]){
        sx2.fillStyle=pass>0?"#fff4dc":"#18263a";
        for(let x=0;x<ys.length;x++){
          const a=angAt(x);
          const slope=L.shape(a+4)-L.shape(a-4);
          const sunSide=Math.sin((SUN.az-a)*Math.PI/180);   // 0 con sole davanti o dietro
          const lit=-slope*sunSide;
          if(Math.sign(lit)!==pass) continue;
          sx2.globalAlpha=Math.min(L.shade,Math.abs(lit)*3);
          sx2.fillRect(x,ys[x],1,baseY-ys[x]+2);
        }
      }
      sx2.globalAlpha=1;
      sx2.globalCompositeOperation="destination-in";   // sfuma l'effetto scendendo dalla cresta
      const fade=sx2.createLinearGradient(0,minY,0,baseY);
      fade.addColorStop(0,"rgba(0,0,0,1)"); fade.addColorStop(0.75,"rgba(0,0,0,0.35)"); fade.addColorStop(1,"rgba(0,0,0,0)");
      sx2.fillStyle=fade; sx2.fillRect(0,0,W,H);
      sx2.globalCompositeOperation="source-over";
      ctx.drawImage(sh,0,0,W,H);
    }

    if(L.trees){  // conifere sulle colline vicine
      for(const t of PANO.trees){
        const tx=xAt(t.a);
        if(tx<-10||tx>W+10) continue;
        const xi=Math.max(0,Math.min(ys.length-1,Math.round(tx)));
        const by=ys[xi]+t.dy*H*0.035+3;
        const th=(9+t.s*12)*sc, tw=th*0.42;
        ctx.fillStyle=t.shade>0.5?"#24432a":"#2e5233";
        ctx.beginPath(); ctx.moveTo(tx,by-th); ctx.lineTo(tx+tw,by); ctx.lineTo(tx-tw,by); ctx.closePath(); ctx.fill();
      }
    }
  });

  // Vignettatura leggera ai bordi
  const vg=ctx.createRadialGradient(W/2,H*0.55,Math.min(W,H)*0.35,W/2,H*0.55,Math.max(W,H)*0.8);
  vg.addColorStop(0,"rgba(0,0,0,0)"); vg.addColorStop(1,"rgba(0,0,0,0.22)");
  ctx.fillStyle=vg; ctx.fillRect(0,0,W,H);

  // Punti della carta: segnaposto con nome, all'azimut del punto visto dal centro della carta
  const mainIdx=PANO.layers.findIndex(L=>L.main);
  for(const p of pois){
    const dx=p.rx-0.5, dy=-(p.ry-0.5);
    const poiAz=((Math.atan2(dx,dy)*180/Math.PI)+360)%360;
    const dv=((poiAz-vDir+540)%360)-180;
    if(Math.abs(dv)>FOV/2-4) continue;
    const px=W/2+(dv/FOV)*W;
    const color=COLORS[p.type]||"#f39c12";
    const ridge=ridgeOf[mainIdx][Math.max(0,Math.min(ridgeOf[mainIdx].length-1,Math.round(px)))];
    const labelY=Math.max(30,ridge-30), baseY=H*0.80;
    ctx.save();
    ctx.font="600 12.5px "+PANO_FONT;
    const tw=ctx.measureText(p.name).width, pw=tw+30, ph=24, lx=px-pw/2, ly=labelY-ph/2;
    // asta
    ctx.strokeStyle="rgba(255,255,255,0.9)"; ctx.lineWidth=1.5;
    ctx.shadowColor="rgba(0,0,0,0.35)"; ctx.shadowBlur=3;
    ctx.beginPath(); ctx.moveTo(px,labelY+ph/2); ctx.lineTo(px,baseY); ctx.stroke();
    // base
    ctx.fillStyle=color; ctx.beginPath(); ctx.ellipse(px,baseY,5,2.5,0,0,Math.PI*2); ctx.fill();
    // etichetta
    ctx.shadowColor="rgba(0,0,0,0.25)"; ctx.shadowBlur=8; ctx.shadowOffsetY=2;
    ctx.fillStyle="rgba(255,255,255,0.96)";
    ctx.beginPath(); ctx.moveTo(lx+ph/2,ly); ctx.arcTo(lx+pw,ly,lx+pw,ly+ph,ph/2); ctx.arcTo(lx+pw,ly+ph,lx,ly+ph,ph/2);
    ctx.arcTo(lx,ly+ph,lx,ly,ph/2); ctx.arcTo(lx,ly,lx+pw,ly,ph/2); ctx.closePath(); ctx.fill();
    ctx.shadowColor="transparent";
    ctx.fillStyle=color; ctx.beginPath(); ctx.arc(lx+12,labelY,4,0,Math.PI*2); ctx.fill();
    ctx.fillStyle="#16302a"; ctx.textAlign="left"; ctx.textBaseline="middle";
    ctx.fillText(p.name,lx+21,labelY+0.5);
    ctx.restore();
  }
  // Linea azimut dalla freccia DIR (solo quando allineato)
  if(compassVisible){
    const totBez=((bodyAngle+bezelAngle)%360+360)%360;
    const gap=totBez>180?totBez-360:totBez;
    const az=((-bezelAngle%360)+360)%360;
    if(Math.abs(gap)<2){
      const rad=bodyAngle*Math.PI/180;
      const scaleX=257/160, scaleY=450/280;
      const tipX=compassX+(80+160*Math.sin(rad))*scaleX;
      const tipY=compassY+(170-160*Math.cos(rad))*scaleY;
      const dirX=Math.sin(rad), dirY=-Math.cos(rad);
      const maxLen=280;
      let t=maxLen;
      if(dirX>0) t=Math.min(t,(W-tipX)/dirX);
      else if(dirX<0) t=Math.min(t,(-tipX)/dirX);
      if(dirY<0) t=Math.min(t,(-tipY)/dirY);
      else if(dirY>0) t=Math.min(t,(H-tipY)/dirY);
      t=Math.max(t,60);
      const endX=tipX+dirX*t, endY=tipY+dirY*t;
      ctx.save();
      ctx.strokeStyle="#e74c3c"; ctx.lineWidth=2;
      ctx.setLineDash([8,4]);
      ctx.shadowColor="rgba(0,0,0,0.5)"; ctx.shadowBlur=4;
      ctx.beginPath(); ctx.moveTo(tipX,tipY); ctx.lineTo(endX,endY); ctx.stroke();
      ctx.setLineDash([]);
      const perpX=-dirY, perpY=dirX;
      const lx=endX+perpX*22, ly=endY+perpY*22;
      ctx.shadowColor="rgba(0,0,0,0.7)"; ctx.shadowBlur=6;
      ctx.fillStyle="#ffffff"; ctx.font="700 17px "+PANO_FONT;
      ctx.textAlign="center"; ctx.textBaseline="middle";
      ctx.fillText(fmt(az)+"°", lx, ly);
      ctx.restore();
    }
  }
}

function toggleView(){
  panoramaMode=!panoramaMode;
  const mapImg=document.getElementById("map-img");
  const overlay=document.getElementById("overlay");
  if(mapImg) mapImg.style.display=panoramaMode?"none":"block";
  if(overlay) overlay.style.display=panoramaMode?"none":"block";
  const cv=document.getElementById("panorama-canvas");
  cv.style.display=panoramaMode?"block":"none";
  const hint=document.getElementById("direction-hint");
  if(hint&&!panoramaMode) hint.style.display="none";
  if(panoramaMode){ bodyAngle=0; }  // reset corpo, ghiera/azimut invariati
  const btn=document.getElementById("view-toggle");
  btn.classList.toggle("pano",panoramaMode);
  mapWrap.classList.toggle("pano",panoramaMode);
  if(panoramaMode){
    if(!compassVisible){
      compassVisible=true;
      compassWrap.classList.add("visible");
      document.querySelector(".c-toggle").classList.add("on");
    }
    resizePanorama();drawPanorama();
  }
} // bussola

// Genera tacche e label ghiera
function buildBezelTicks(){
  const tG = document.getElementById("bezel-ticks");
  const lG = document.getElementById("bezel-labels");
  tG.innerHTML=""; lG.innerHTML="";
  const R=71, rMaj=61, rMin=66;
  for(let i=0;i<360;i++){
    const rad=(i-90)*Math.PI/180;
    const isMaj=(i%10===0), is5=(i%5===0);
    const r1=is5?rMaj:rMin;
    const x1=CX+R*Math.cos(rad), y1=CY+R*Math.sin(rad);
    const x2=CX+r1*Math.cos(rad), y2=CY+r1*Math.sin(rad);
    const line=document.createElementNS("http://www.w3.org/2000/svg","line");
    line.setAttribute("x1",x1.toFixed(2));line.setAttribute("y1",y1.toFixed(2));
    line.setAttribute("x2",x2.toFixed(2));line.setAttribute("y2",y2.toFixed(2));
    line.setAttribute("stroke",isMaj?"rgba(200,220,255,0.85)":"rgba(150,180,255,0.4)");
    line.setAttribute("stroke-width",isMaj?"1.5":"0.8");
    tG.appendChild(line);
    if(isMaj){
      const rL=50;
      const xl=CX+rL*Math.cos(rad), yl=CY+rL*Math.sin(rad);
      const txt=document.createElementNS("http://www.w3.org/2000/svg","text");
      txt.setAttribute("x",xl.toFixed(2));txt.setAttribute("y",yl.toFixed(2));
      txt.setAttribute("text-anchor","middle");txt.setAttribute("dominant-baseline","middle");
      txt.setAttribute("font-family","Segoe UI,sans-serif");
      if(i===0||i===90||i===180||i===270){
        txt.setAttribute("font-size","9");txt.setAttribute("font-weight","700");
        txt.setAttribute("fill","rgba(220,240,255,0.95)");
        txt.textContent=i===0?"N":i===90?"E":i===180?"S":"W";
        lG.appendChild(txt);
      }
    }
  }
}
buildBezelTicks();

function arcPath(cx,cy,r,fromDeg,toDeg){
  const toRad=d=>(d-90)*Math.PI/180;
  const x1=cx+r*Math.cos(toRad(fromDeg)),y1=cy+r*Math.sin(toRad(fromDeg));
  const norm=((toDeg%360)+360)%360;
  if(norm===0) return "";
  const x2=cx+r*Math.cos(toRad(norm)),y2=cy+r*Math.sin(toRad(norm));
  const large=norm>180?1:0;
  return `M${x1.toFixed(2)},${y1.toFixed(2)} A${r},${r} 0 ${large},1 ${x2.toFixed(2)},${y2.toFixed(2)}`;
}

function startApp(){
  const overlay=document.getElementById("home-overlay");
  if(overlay){ overlay.classList.add("hidden"); setTimeout(()=>overlay.style.display="none",400); }
}
function showHome(){
  const overlay=document.getElementById("home-overlay");
  if(overlay){ overlay.style.display="flex"; requestAnimationFrame(()=>overlay.classList.remove("hidden")); }
}

function resetAll(){
  if(panoramaMode) toggleView();
  bodyAngle=0; bezelAngle=0;
  if(compassVisible){
    compassVisible=false;
    compassWrap.classList.remove("visible");
    const btn=document.getElementById("compass-toggle");
    if(btn) btn.classList.remove("on");
  }
  applyTransforms();
  setStatus("Reimpostato");
}
function applyTransforms(){
  // Corpo ruota attorno allo stesso centro della ghiera (CX, CY) per evitare drift
  bodyGroup.setAttribute("transform","rotate("+bodyAngle+","+CX+","+CY+")");

  // La ghiera ruota attorno al suo centro (CX, CY)
  // Il suo angolo totale = bodyAngle + bezelAngle
  // In questo modo quando ruoti il corpo la ghiera segue,
  // quando ruoti solo la ghiera il corpo rimane fermo.
  const totalBezel = bodyAngle + bezelAngle;
  bezelGroup.setAttribute("transform","rotate("+totalBezel+","+CX+","+CY+")");

  // L'ago (needle-group) non ha transform — è sempre fisso verso Nord

  // Display valori
  const bNorm = ((bodyAngle%360)+360)%360;
  const bzNorm = ((bezelAngle%360)+360)%360;
  // Azimut = valore letto sulla ghiera alla linea di direzione
  // Dipende solo da bezelAngle, non cambia ruotando il corpo
  const az = ((-bezelAngle)%360+360)%360;

  document.getElementById("body-display").innerHTML  = fmt(bNorm)  +" <span>°</span>";
  document.getElementById("bezel-display").innerHTML = fmt(bzNorm) +" <span>°</span>";
  document.getElementById("azimut-display").innerHTML= fmt(az)     +" <span>°</span>";
  const azLabel = document.getElementById("az-label");
  if(azLabel) azLabel.textContent = fmt(az);
  const bs=document.getElementById("body-slider");
  const bzs=document.getElementById("bezel-slider");
  if(bs) bs.value=bodyAngle;
  if(bzs) bzs.value=bezelAngle;
  // Indicatore allineamento ago–N
  const totalBez=((bodyAngle+bezelAngle)%360+360)%360;
  const alignGap=totalBez>180?totalBez-360:totalBez;
  const arcEl=document.getElementById("align-arc");
  const statusEl=document.getElementById("align-status");
  const aligned=Math.abs(alignGap)<2;
  if(arcEl){
    if(aligned){arcEl.setAttribute("d","");}
    else{arcEl.setAttribute("d",arcPath(CX,CY,77,0,totalBez));arcEl.setAttribute("stroke",Math.abs(alignGap)<12?"#f9a825":"#e53935");}
  }
  if(statusEl){
    if(aligned){statusEl.textContent="✓ ALLINEATO";statusEl.setAttribute("fill","#43a047");}
    else{const dir=alignGap>0?"←":"→";statusEl.textContent=dir+" "+Math.abs(Math.round(alignGap))+"°";statusEl.setAttribute("fill",Math.abs(alignGap)<12?"#f9a825":"#e53935");}
  }
  if(panoramaMode) requestPanorama();
  const hint=document.getElementById("direction-hint");
  if(hint) hint.style.display=(panoramaMode&&aligned)?"block":"none";
}

function fmt(a){return String(Math.round(((a%360)+360)%360)).padStart(3,"0");}

function rotateBody(delta){
  bodyAngle = (bodyAngle + delta + 360) % 360;
  applyTransforms();
}
function rotateBezel(delta){
  bezelAngle = (bezelAngle + delta + 360) % 360;
  applyTransforms();
}
function setBodyDirect(){
  const v=parseInt(document.getElementById("body-input").value);
  if(!isNaN(v)){bodyAngle=((v%360)+360)%360;applyTransforms();}
}
function setBezelDirect(){
  const v=parseInt(document.getElementById("bezel-input").value);
  if(!isNaN(v)){bezelAngle=((v%360)+360)%360;applyTransforms();}
}
function resetCompass(){bezelAngle=0;bodyAngle=0;applyTransforms();setStatus("Bussola azzerata");}

function toggleCompass(){
  compassVisible=!compassVisible;
  compassWrap.classList.toggle("visible",compassVisible);
  const btn=document.getElementById("compass-toggle");
  btn.classList.toggle("on",compassVisible);
  setStatus(compassVisible?"Bussola attiva — trascina per spostarla":"Bussola nascosta");
}

// Drag bussola: rotazionale (dentro ghiera) o posizionale (housing)
compassWrap.addEventListener("mousedown",(e)=>{
  if(!compassVisible) return;
  e.stopPropagation();
  const rect=compassWrap.getBoundingClientRect();
  const mx=e.clientX-rect.left, my=e.clientY-rect.top;
  const scaleX=257/160, scaleY=450/280;
  const cx=80*scaleX, cy=170*scaleY;
  const dist=Math.hypot(mx-cx,my-cy);
  if(dist<=71*scaleX){
    // Drag rotazionale — ruota corpo
    let lastAng=Math.atan2(my-cy,mx-cx);
    const onMove=(ev)=>{
      const r2=compassWrap.getBoundingClientRect();
      const nx=ev.clientX-r2.left, ny=ev.clientY-r2.top;
      const ang=Math.atan2(ny-cy,nx-cx);
      let delta=(ang-lastAng)*180/Math.PI;
      if(delta>180) delta-=360;
      if(delta<-180) delta+=360;
      bodyAngle=((bodyAngle+delta)%360+360)%360;
      lastAng=ang;
      applyTransforms();
    };
    const onUp=()=>{document.removeEventListener("mousemove",onMove);document.removeEventListener("mouseup",onUp);};
    document.addEventListener("mousemove",onMove);
    document.addEventListener("mouseup",onUp);
  } else {
    // Drag posizionale — sposta bussola
    const startX=e.clientX-compassX, startY=e.clientY-compassY;
    const onMove=(ev)=>{
      compassX=ev.clientX-startX; compassY=ev.clientY-startY;
      compassWrap.style.left=compassX+"px"; compassWrap.style.top=compassY+"px";
    };
    const onUp=()=>{document.removeEventListener("mousemove",onMove);document.removeEventListener("mouseup",onUp);};
    document.addEventListener("mousemove",onMove);
    document.addEventListener("mouseup",onUp);
  }
});

applyTransforms();

// Drag panorama per ruotare la vista (mouse + touch)
(function(){
  const cv=document.getElementById("panorama-canvas");
  cv.addEventListener("mousedown",(e)=>{
    if(!panoramaMode) return;
    e.preventDefault();
    const W=cv.getBoundingClientRect().width||800;
    let lastX=e.clientX;
    const onMove=(ev)=>{
      bodyAngle=((bodyAngle+(ev.clientX-lastX)*(90/W))%360+360)%360;
      lastX=ev.clientX;
      applyTransforms();
    };
    const onUp=()=>{document.removeEventListener("mousemove",onMove);document.removeEventListener("mouseup",onUp);};
    document.addEventListener("mousemove",onMove);
    document.addEventListener("mouseup",onUp);
  });
  cv.addEventListener("touchstart",(e)=>{
    if(!panoramaMode) return;
    e.preventDefault();
    const W=cv.getBoundingClientRect().width||800;
    let lastX=e.touches[0].clientX;
    const onMove=(ev)=>{
      bodyAngle=((bodyAngle+(ev.touches[0].clientX-lastX)*(90/W))%360+360)%360;
      lastX=ev.touches[0].clientX;
      applyTransforms();
    };
    const onEnd=()=>{document.removeEventListener("touchmove",onMove);document.removeEventListener("touchend",onEnd);};
    document.addEventListener("touchmove",onMove,{passive:false});
    document.addEventListener("touchend",onEnd);
  },{passive:false});
})();

// Ripristina i punti salvati nella sessione precedente
if(loadState()){ renderAll(); setStatus("Ripristinati "+pois.length+" punti salvati"); }
