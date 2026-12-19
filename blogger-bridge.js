(()=>{'use strict';const root=document.getElementById('bv-brick-blog');if(!root)return;
const frame=document.getElementById('brick-frame'),base=new URL(frame.src).origin,repo=new URL('.',frame.src).href;let height=0,legacy=false,legacyLoading=false,scrollTimer,ready=false,pendingMode=null,resizeTimer,lastViewport="";
const reduced=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
// Use the same header clearance for landing and height calculation. Avoid measuring the
// iframe against its CURRENT scroll position (which would create a resize feedback loop).
function geometry(){
 const vv=window.visualViewport,h=Math.round(vv?.height||innerHeight),offset=vv?.offsetTop||0;
 const fr=frame.getBoundingClientRect();
 let clearance=48;
 // Detect real fixed/sticky top bars, excluding full-screen overlays and narrow floating buttons.
 const x=Math.max(1,Math.min(innerWidth-2,fr.left+Math.min(fr.width/2,100)));
 for(const y of [offset+2,offset+24,offset+56,offset+88]){
  if(y>=offset+h*.38)continue;
  for(const node of document.elementsFromPoint(x,y)){
   for(let el=node;el&&el!==document.body;el=el.parentElement){
    const pos=getComputedStyle(el).position;if(pos!=='fixed'&&pos!=='sticky')continue;
    const r=el.getBoundingClientRect();
    if(r.width>=innerWidth*.45&&r.top<=offset+clearance+4&&r.bottom>offset&&r.bottom<=offset+h*.38)clearance=Math.max(clearance,Math.ceil(r.bottom-offset+8));
   }
  }
 }
 // Game CTA aligns the iframe itself (not the external duplicate title strip).
 const outerWidth=Math.round(vv?.width||innerWidth);const t=window.screen?.orientation?.type,sw=window.screen?.width,sh=window.screen?.height;const portrait=typeof t==="string"&&/^(portrait|landscape)/.test(t)?t.startsWith("portrait"):(sw>0&&sh>0&&sw!==sh?sw<sh:outerWidth<=h);
 return {height:h,outerWidth,portrait,offset,clearance,availableHeight:Math.max(1,Math.floor(h-clearance-12)),width:Math.round(frame.clientWidth)};
}
function scroll(id,reason='navigate'){
 const el=document.getElementById(id);if(!el)return;clearTimeout(scrollTimer);
 const move=()=>{if(id==='brick-play'){
  const g=geometry();window.scrollTo({top:Math.max(0,window.scrollY+frame.getBoundingClientRect().top-g.clearance-g.offset),behavior:reduced()||reason==='start'?'instant':'smooth'});viewport();
 }else el.scrollIntoView({block:'start',behavior:reduced()?'auto':'smooth'});};
 if(reason==='start')move();else scrollTimer=setTimeout(move,60);
}
function send(data){frame.contentWindow?.postMessage(data,base);}
function viewport(force=false){const g=geometry(),sig=[g.height,g.availableHeight,g.width,g.outerWidth,g.portrait].join('|');if(!force&&sig===lastViewport)return;lastViewport=sig;send({type:'bv-brick-viewport',height:g.height,availableHeight:g.availableHeight,width:g.width,outerWidth:g.outerWidth,portrait:g.portrait});}
function pauseNew(){send({type:'bv-brick-pause'});}
function flush(){viewport(true);if(ready&&pendingMode){send({type:'bv-brick-select',mode:pendingMode});pendingMode=null;}}
window.addEventListener('message',e=>{if(e.source!==frame.contentWindow||e.origin!==base||e.data?.version!==2)return;const d=e.data;if(d.type==='bv-brick-ready'){ready=true;document.getElementById('brick-load').hidden=true;flush();}if(d.type==='bv-brick-height'&&Number.isFinite(d.height)){let n=Math.max(320,Math.min(1800,Math.ceil(d.height)));if(Math.abs(n-height)>1){height=n;frame.style.height=n+'px';}document.getElementById('brick-load').hidden=true;}if(d.type==='bv-brick-scroll')scroll('brick-play',d.reason);});
frame.addEventListener('load',()=>{document.getElementById('brick-load').hidden=true;viewport(true);});
function scheduleViewport(){clearTimeout(resizeTimer);resizeTimer=setTimeout(viewport,100);}window.addEventListener('resize',scheduleViewport);window.addEventListener('scroll',scheduleViewport,{passive:true});window.visualViewport?.addEventListener('resize',scheduleViewport);window.screen?.orientation?.addEventListener?.('change',scheduleViewport);document.addEventListener('visibilitychange',()=>{if(document.hidden)pauseNew();});
new ResizeObserver(scheduleViewport).observe(root);
async function openLegacy(){pauseNew();const target=document.getElementById('brick-legacy-body');target.hidden=false;if(legacy){scroll('rb32-game');return;}if(legacyLoading)return;legacyLoading=true;document.getElementById('brick-legacy-status').textContent='기존 게임을 불러오는 중...';try{const tpl=document.getElementById('brick-legacy-template');target.replaceChildren(tpl.content.cloneNode(true));const style=document.createElement('link');style.rel='stylesheet';style.href=repo+'legacy.css?v=2.2.0';await new Promise((resolve,reject)=>{style.onload=resolve;style.onerror=reject;document.head.append(style);});const script=document.createElement('script');script.src=repo+'legacy-engine.js?v=2.2.0';await new Promise((resolve,reject)=>{script.onload=resolve;script.onerror=reject;document.body.append(script);});legacy=true;document.getElementById('brick-legacy-status').textContent='기존 게임의 기록과 이어하기는 이전과 동일한 저장 키를 사용합니다.';scroll('rb32-game');}catch(e){target.replaceChildren();document.getElementById('brick-legacy-status').textContent='기존 게임을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.';}finally{legacyLoading=false;}}
const modes=['classic','blast','maze','endless','zen'];
root.addEventListener('click',e=>{let a=e.target.closest('[data-bb-mode]');if(a){e.preventDefault();const mode=a.dataset.bbMode;if(!modes.includes(mode))return;pendingMode=mode;flush();if(!ready){const desired=mode;setTimeout(()=>{if(!ready&&pendingMode===desired){frame.src=repo+'index.html?embed=1&v=2.2.0&mode='+encodeURIComponent(desired);}},700);}scroll('brick-play');return;}let link=e.target.closest('a[href^="#"]');if(!link)return;let id=link.getAttribute('href').slice(1);if(!document.getElementById(id)&&id!=='rb32-game')return;e.preventDefault();history.replaceState(null,'','#'+id);if(id==='brick-legacy'||id==='rb32-game')openLegacy();else scroll(id);});
document.getElementById('brick-legacy-open').addEventListener('click',openLegacy);
function land(){if(location.hash==='#rb32-game'||location.hash==='#brick-legacy'||new URLSearchParams(location.search).has('s'))openLegacy();else if(location.hash==='#brick-play')scroll('brick-play');}window.addEventListener('hashchange',land);window.addEventListener('load',land,{once:true});if(document.readyState==='complete')land();
function initAds(){const ads=root.querySelectorAll('ins.adsbygoogle');function mount(ins){if(ins.dataset.bbPushed||ins.dataset.adsbygoogleStatus)return;ins.dataset.bbPushed='1';try{(window.adsbygoogle=window.adsbygoogle||[]).push({});}catch{}}if('IntersectionObserver'in window){let io=new IntersectionObserver(entries=>{for(const e of entries)if(e.isIntersecting){mount(e.target);io.unobserve(e.target);}},{rootMargin:'160px'});ads.forEach(a=>io.observe(a));}else ads.forEach(mount);}initAds();viewport();
})();
