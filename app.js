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
  if(panoramaMode) drawPanorama();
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

function resizePanorama(){
  const cv=document.getElementById("panorama-canvas");
  const r=mapWrap.getBoundingClientRect();
  cv.width=Math.round(r.width); cv.height=Math.round(r.height);
}

function drawPanorama(){
  const cv=document.getElementById("panorama-canvas");
  if(!cv||!panoramaMode) return;
  const ctx=cv.getContext("2d");
  const W=cv.width, H=cv.height;
  const FOV=90;
  const vDir=((bodyAngle%360)+360)%360;

  const sky=ctx.createLinearGradient(0,0,0,H*0.65);
  sky.addColorStop(0,"#1565c0"); sky.addColorStop(1,"#90caf9");
  ctx.fillStyle=sky; ctx.fillRect(0,0,W,H);

  const gnd=ctx.createLinearGradient(0,H*0.62,0,H);
  gnd.addColorStop(0,"#558b2f"); gnd.addColorStop(1,"#33691e");
  ctx.fillStyle=gnd; ctx.fillRect(0,H*0.62,W,H*0.38);

  const HRZ=H*0.65, MAXH=H*0.52;
  function drawMtLayer(offset,colorTop,colorBase,scale){
    ctx.beginPath(); ctx.moveTo(0,HRZ);
    for(let x=0;x<=W;x++){
      const ang=((vDir-FOV/2+(x/W)*FOV+offset)%360+360)%360;
      ctx.lineTo(x, HRZ-heightAt(ang)*MAXH*scale);
    }
    ctx.lineTo(W,HRZ); ctx.closePath();
    const g=ctx.createLinearGradient(0,0,0,HRZ);
    g.addColorStop(0,colorTop); g.addColorStop(1,colorBase);
    ctx.fillStyle=g; ctx.fill();
  }
  drawMtLayer(15,"#546e7a","#607d8b",0.75);
  drawMtLayer(0,"#37474f","#455a64",1.00);

  ctx.fillStyle="rgba(255,255,255,0.7)";
  for(let x=0;x<=W;x++){
    const ang=((vDir-FOV/2+(x/W)*FOV)%360+360)%360;
    const h=heightAt(ang);
    if(h>0.58){
      const y=HRZ-h*MAXH;
      const snowH=(h-0.58)/0.42*MAXH*0.22;
      ctx.fillRect(x,y,1,snowH);
    }
  }

  for(const p of pois){
    const dx=p.rx-0.5, dy=-(p.ry-0.5);
    const poiAz=((Math.atan2(dx,dy)*180/Math.PI)+360)%360;
    const dv=((poiAz-vDir+540)%360)-180;
    if(Math.abs(dv)>FOV/2-4) continue;
    const px=W/2+(dv/FOV)*W;
    const color=COLORS[p.type]||"#f39c12";
    ctx.strokeStyle=color; ctx.lineWidth=2;
    ctx.beginPath(); ctx.moveTo(px,H*0.72); ctx.lineTo(px,H*0.58); ctx.stroke();
    ctx.fillStyle=color; ctx.font="bold 11px Segoe UI"; ctx.textAlign="center";
    ctx.fillText(p.name,px,H*0.56);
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
      ctx.fillStyle="#ffffff"; ctx.font="bold 17px Segoe UI";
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
  if(panoramaMode) drawPanorama();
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
