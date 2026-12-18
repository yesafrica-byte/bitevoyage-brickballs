/* V3.6 original gameplay + isolated scope; legacy ad highlight removed */
(()=>{

/* =========================================================
   v3.2 CORE (single-file body-only)
   ========================================================= */

/* ---------- Helpers ---------- */
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const now=()=>performance.now();
const fmt=n=>(Number(n)||0).toLocaleString();
const safeText=v=>String(v??"").replace(/[\u0000-\u001F\u007F]/g,"");
const isTouch=()=>("ontouchstart" in window) || (navigator.maxTouchPoints>0);

/* ---------- Date helpers ---------- */
function pad2(n){ return String(n).padStart(2,"0"); }
function ymd(d=new Date()){
  return d.getFullYear()+"-"+pad2(d.getMonth()+1)+"-"+pad2(d.getDate());
}

  
  /* ---------- Magic symbol (safe glyphs) ---------- */
function magicSymbol(type){
  if(type === "hfire") return "ㅡ";   // horizontal
  if(type === "vfire") return "ㅣ";   // vertical
  if(type === "cross") return "+";    // cross
  return "*";
}

/* ---------- Toast ---------- */
const toastEl=document.getElementById("rb32-toast");
let toastUntil=0;
function toast(msg,ms=980){
  toastEl.textContent=safeText(msg);
  toastEl.hidden=false;
  toastUntil=now()+ms;
  setTimeout(()=>{ if(now()>=toastUntil) toastEl.hidden=true; }, ms+80);
}

/* ---------- Sound / Haptic ---------- */
const LSKEY={
  todayDate:"rb32_today_date",
  todayBest:"rb32_today_best",
  todayBestAt:"rb32_today_best_at",
  allBest:"rb32_all_best",
  allBestAt:"rb32_all_best_at",
  hist:"rb32_hist",
  diff:"rb32_diff",
  sound:"rb32_sound",
  haptic:"rb32_haptic",
  state:"rb32_state_v32"
};
  
// [ADD] Ad / Bonus keys
LSKEY.goCount = "rb32_go_count";
LSKEY.bonusPending = "rb32_bonus_pending";
  
  
// [ADD] Interstitial ad session cap
LSKEY.adSessionCount = "rb32_ad_session_count";
  

let soundOn=(localStorage.getItem(LSKEY.sound)??"1")==="1";
let hapticOn=(localStorage.getItem(LSKEY.haptic)??"1")==="1";
const soundBtn=document.getElementById("rb32-sound");
const hapticBtn=document.getElementById("rb32-haptic");
function paintToggles(){
  soundBtn.textContent=soundOn?"🔊":"🔇";
  hapticBtn.textContent=hapticOn?"📳":"📴";
}
paintToggles();
soundBtn.onclick=()=>{ soundOn=!soundOn; localStorage.setItem(LSKEY.sound,soundOn?"1":"0"); paintToggles(); toast(soundOn?"Sound ON":"Sound OFF"); };
hapticBtn.onclick=()=>{ hapticOn=!hapticOn; localStorage.setItem(LSKEY.haptic,hapticOn?"1":"0"); paintToggles(); toast(hapticOn?"Haptic ON":"Haptic OFF"); };
function vib(ms){ if(!hapticOn) return; if(navigator.vibrate) navigator.vibrate(ms); }
let ac=null;
function beep(freq,dur,vol=0.06){
  if(!soundOn) return;
  try{
    ac=ac||new (window.AudioContext||window.webkitAudioContext)();
    const o=ac.createOscillator(), g=ac.createGain();
    o.type="sine"; o.frequency.value=freq;
    g.gain.value=vol;
    o.connect(g); g.connect(ac.destination);
    o.start();
    setTimeout(()=>{ try{o.stop();}catch(e){} }, dur);
  }catch(e){}
}
const SFX={
  shoot(){beep(760,40,0.06);},
  hit(){beep(560,22,0.05);},
  brk(){beep(380,46,0.06);},
  plus(){beep(920,40,0.06);},
  next(){beep(680,30,0.05);},
  warn(){beep(240,30,0.06);},
  pop(){beep(1020,48,0.06);}
};

/* ---------- AdSense: guarded + lazy mount (stable) ---------- */
function mountAd(box){
  try{
    if(!box || box.__mounted) return;
    box.__mounted = true;
    const slot=box.getAttribute("data-ad-slot")||"1443087299";
    box.innerHTML =
      '<ins class="adsbygoogle" style="display:block" data-ad-client="ca-pub-9524179834302691" '+
      'data-ad-slot="'+slot+'" data-ad-format="auto" data-full-width-responsive="true"></ins>';
    (window.adsbygoogle=window.adsbygoogle||[]).push({});
  }catch(e){}
}
function initAdsLazy(){
  const boxes=[...document.querySelectorAll(".rb32-ad")];
  if(!boxes.length) return;
  const io=("IntersectionObserver" in window)
    ? new IntersectionObserver(es=>{
        es.forEach(en=>{
          if(en.isIntersecting){ mountAd(en.target); io.unobserve(en.target); }
        });
      },{root:null,rootMargin:"240px 0px",threshold:0.02})
    : null;
  boxes.forEach(b=>{ if(io) io.observe(b); else setTimeout(()=>mountAd(b),250); });
}
setTimeout(initAdsLazy,220);
  
// [ADD] reset interstitial count per session
if(sessionStorage.getItem(LSKEY.adSessionCount) === null){
  sessionStorage.setItem(LSKEY.adSessionCount, "0");
}

  

/* =========================================================
   WORLD (fixed logical size)
   ========================================================= */
const LW=360, LH=640;
const COLS=7;
const CELL=Math.floor(LW/COLS); // 51
const TOP = 92;


const WALL=8;
const BASE_Y=LH-14;

/* sizes */
const BALL_R=4.8;

/* danger notice */
const DANGER_Y = BASE_Y - (CELL*1.05); // near last row

/* =========================================================
   DIFFICULTY (separated & easy to tune)
   ========================================================= */

// 🔧 Global magic spawn boost (stress relief / difficulty down)
const MAGIC_GLOBAL_BOOST = 1.2; // +20%

const DIFF = {

  relax: {
    label: "Relax",

    hpMul: 1.55,
    // 🔹 블록 체력 배수
    //   - 스테이지/볼 수 기반 기본 HP에 곱해짐
    //   - 낮을수록 블록이 빨리 깨져 스트레스 ↓

    speedMul: 1.00,
    // 🔹 공 속도 배수
    //   - baseSpeed에 곱해짐
    //   - 1.0 = 가장 느리고 안정적인 반사

    spawn: [2, 3],
    // 🔹 한 턴에 생성되는 블록 개수 범위
    //   - [최소, 최대]
    //   - 판 밀도 조절 핵심 값

    plus: 0.74,
    // 🔹 +1 볼 아이템 출현 확률 계수
    //   - 높을수록 생존력 급상승

    magic: 0.50,
    // 🔹 매직 브릭 출현 확률 계수 (base)
    //   - 실제 적용 시 MAGIC_GLOBAL_BOOST가 곱해짐

    gap: 0.026
    // 🔹 멀티볼 발사 간격 (초 단위)
    //   - 값이 클수록 공이 퍼져서 안정적
  },

  standard: {
    label: "Standard",

    hpMul: 1.90,
    // 🔹 블록 체력 배수
    //   - 기본 난이도 기준선

    speedMul: 1.20,
    // 🔹 공 속도 배수
    //   - 반사 컨트롤 요구 시작 지점

    spawn: [2, 4],
    // 🔹 블록 생성 수 범위
    //   - 중후반 체감 난이도 상승 요인

    plus: 0.58,
    // 🔹 +1 볼 아이템 확률
    //   - 실력 + 운 조합 난이도

    magic: 0.41,
    // 🔹 매직 브릭 출현 확률 계수 (base)

    gap: 0.024
    // 🔹 멀티볼 발사 간격
    //   - Relax보다 살짝 더 타이트
  },

  challenge: {
    label: "Challenge",

    hpMul: 2.30,
    // 🔹 블록 체력 배수
    //   - 장기전 + 압박감 극대화

    speedMul: 1.55,
    // 🔹 공 속도 배수
    //   - 반사 실수 허용 거의 없음

    spawn: [3, 5],
    // 🔹 블록 생성 수 범위
    //   - 판 밀도 최상

    plus: 0.46,
    // 🔹 +1 볼 아이템 확률
    //   - 생존은 거의 보너스 수준

    magic: 0.36,
    // 🔹 매직 브릭 출현 확률 계수 (base)

    gap: 0.020
    // 🔹 멀티볼 발사 간격
    //   - 매우 촘촘 → 난사 느낌
  }
};





function preset(k){ return DIFF[k] || DIFF.standard; }

/* =========================================================
   CONFIG (feel tuning)
   ========================================================= */
const CFG={
  startBalls:16,
  baseSpeed:1040,
  stageStart:6,

  // dt/physics
  dtCap:0.020,        // hard clamp
  subStep:0.0065,     // for stable sweep steps
  maxCollPerStep:3,   // anti infinite bounce

  // grid
  gridAlpha:0.085,
  gridSoft:0.55,

  // gather (조르륵)
  gatherSpeed:10.5,
  gatherSnap:1.10,
  gatherGapIdeal:6.2,
  gatherGapMin:1.9,
  gatherSafeMargin:18,

  // FX
  fxMax:220
};

/* =========================================================
   VIEWPORT / SHELL: "NO DRIFT" POLICY
   - shell size is decided once at boot and locked
   - during play, resize only updates canvas pixel buffer & VIEW mapping
   ========================================================= */
const shell=document.getElementById("rb32-shell");
const cvs=document.getElementById("rb32-canvas");
const ctx=cvs.getContext("2d",{alpha:true});

let DPR=clamp(devicePixelRatio||1,1,2.5);
let VIEW={w:0,h:0,s:1,ox:0,oy:0};
let SHELL_LOCKED=false;
  
  /* [ADD] camera Y offset (render/input must match) */
let CAM_YOFF = 0;

function getStableVHpx(){
  const vv=window.visualViewport;
  const h = vv ? vv.height : window.innerHeight;
  return Math.floor(h);
}
/* V3.4 RESPONSIVE GAME BOARD
   - Mobile portrait keeps V3.3's original 72% height policy.
   - Tablet / PC use spare screen width and height (same 360x640 logical world).
   - Chrome mobile address bar height changes do NOT resize the shell.
   - Orientation / desktop window resize refits only while shot / gather / drag are inactive.
   - Render transform and pointer mapping remain in the original resizeCanvasOnly.
*/
/* V3.5 SAFE HEIGHT FIT: use all available space, not more than the screen.
   - Phone (<600 CSS px) follows EXACT V3.4 calculations.
   - Tablet (600-1023 CSS px, or any touchscreen >=600) fits HUD + board +
     Start/Next Turn into one browser viewport when this is physically possible.
   - Non-touch PCs keep the large V3.4 board to honor the existing PC preference.
   - Logical world 360x640 and pointer mapping/physics are UNCHANGED.
*/
function rb35TabletLike(browserW){
  if(browserW<600) return false;
  if(browserW<1024) return true;
  try { if(window.matchMedia && window.matchMedia('(pointer: coarse)').matches) return true; }catch(e){}
  return (navigator.maxTouchPoints||0)>0;
}
function rb35HeightBudget(){
  const hud=document.querySelector('#rb32-wrap .rb32-topui');
  const hint=document.querySelector('#rb32-wrap .rb32-cta-hint-wrap');
  const start=document.querySelector('#rb32-wrap #rb32-start');
  const next=document.querySelector('#rb32-wrap #rb32-next');
  const rh=hud ? hud.getBoundingClientRect().height : 60;
  const ri=hint ? hint.getBoundingClientRect().height : 32;
  // At first layout both Start and Next may temporarily be visible before syncUI.
  // Budget for ONE active button, as the game actually displays exactly one.
  const rc=Math.max((start&&start.getBoundingClientRect().height)||0,
                    (next&&next.getBoundingClientRect().height)||0,46);
  // 10px HUD gap, 16px hint margins, 8px action margin, and 50px
  // safety cushion for Blogger/header/browser & non-integer viewport rounding.
  return Math.ceil(ri+16+rc+8+50); // V3.6: HUD is overlaid inside the board top safe area
}
function calcShellSize(){
  const parentW=Math.max(180,Math.floor(shell.parentElement ? shell.parentElement.clientWidth : (shell.clientWidth||LW)));
  const browserW=Math.floor(window.innerWidth||document.documentElement.clientWidth||parentW);
  const gH=Math.max(200,getStableVHpx());
  let w,h;
  if(browserW<600){
    // EXACT original V3.3/V3.4 sizing on narrow/mobile screens.
    const maxH=Math.min(Math.floor(gH*0.72),780);
    const idealH=Math.floor(parentW*(LH/LW));
    h=Math.min(maxH,idealH);
    w=Math.floor(h*(LW/LH));
    if(w<Math.floor(parentW*0.82)){
      w=parentW;
      h=Math.floor(w*(LH/LW));
      h=Math.min(h,maxH);
      w=Math.floor(h*(LW/LH));
    }
  }else{
    const tablet=browserW<1024;
    let maxH=tablet
      ? Math.min(900,Math.floor(gH*1.12))
      : Math.min(1100,Math.floor(gH*1.28));
    // Default on tablets: the entire game including Next Turn remains visible
    // after scrolling to the HUD. This also handles 1024+ CSS px tablets.
    if(rb35TabletLike(browserW)){
      maxH=Math.min(maxH,Math.max(220,Math.floor(gH-rb35HeightBudget())));
    }
    const maxW=tablet ? 515 : 640;
    w=Math.floor(Math.min(parentW,maxW,maxH*(LW/LH)));
    h=Math.round(w*(LH/LW));
  }
  if(browserW>=600){
    w=Math.max(120,Math.min(parentW,w));
    h=Math.round(w*(LH/LW));
  }else{
    // Preserve V3.4 phone's exact final height and geometry.
    h=Math.max(1,h-2);
  }
  return {w,h};
}
function fitShellOnce(){
  const next=calcShellSize();
  const changed=Math.abs((shell.clientWidth||0)-next.w)>1 || Math.abs((shell.clientHeight||0)-next.h)>1;
  shell.style.width=next.w+"px";
  shell.style.height=next.h+"px";
  shell.style.marginLeft="auto";
  shell.style.marginRight="auto";
  SHELL_LOCKED=true;
  return changed;
}
function resizeCanvasOnly(){
  const nextDPR=clamp(devicePixelRatio||1,1,2.5);
  const cssW=shell.clientWidth||360;
  const cssH=shell.clientHeight||640;
  const nextPW=Math.floor(cssW*nextDPR),nextPH=Math.floor(cssH*nextDPR);
  // Avoid clearing the canvas on mobile browser chrome show/hide when the board is unchanged.
  if(VIEW.w===cssW && VIEW.h===cssH && DPR===nextDPR && cvs.width===nextPW && cvs.height===nextPH) return;
  DPR=nextDPR;
  cvs.width=nextPW;
  cvs.height=nextPH;
  const s=Math.min(cssW/LW,cssH/LH);
  const drawW=LW*s,drawH=LH*s;
  const ox=(cssW-drawW)*0.5;
  const oy=(cssH-drawH)*0.5;
  VIEW={w:cssW,h:cssH,s,ox,oy};
  ctx.setTransform(1,0,0,1,0,0);
  // Keep the original V3.2 matching render/input Y camera offset.
  CAM_YOFF=(VIEW.h<700 ? 18 : VIEW.h<900 ? 32 : 56);
}
let rb34LastBrowserW=Math.floor(window.innerWidth||0);
let rb34LastBrowserH=Math.floor(window.innerHeight||0);
let rb34ResizeTimer=null;
function rb34SafeToRefit(){
  // Don't change pointer coordinates while a shot, gather or aiming is active.
  return (G.phase!=="shot" && G.phase!=="gather" && !G.aim.active && !pinchActive);
}
function rb34TryRefit(){
  rb34ResizeTimer=null;
  const currentW=Math.floor(window.innerWidth||0);
  const currentH=Math.floor(window.innerHeight||0);
  const widthChanged=Math.abs(currentW-rb34LastBrowserW)>2;
  // Height-only resizing is useful on desktops, but mobile browser toolbars
  // must NOT cause the game board to jump during play or scrolling.
  const heightChanged=currentW>=1024 && Math.abs(currentH-rb34LastBrowserH)>50;
  if(!widthChanged && !heightChanged) return;
  if(!rb34SafeToRefit()){
    rb34ResizeTimer=setTimeout(rb34TryRefit,260);
    return;
  }
  rb34LastBrowserW=currentW;
  rb34LastBrowserH=currentH;
  if(fitShellOnce()) resizeCanvasOnly();
}
function onResize(){
  // This handler is for meaningful window/orientation changes only.
  if(rb34ResizeTimer!==null) clearTimeout(rb34ResizeTimer);
  rb34ResizeTimer=setTimeout(rb34TryRefit,160);
  resizeCanvasOnly();
}
fitShellOnce();
resizeCanvasOnly();
addEventListener("resize",onResize,{passive:true});
if(window.visualViewport){
  window.visualViewport.addEventListener("resize",resizeCanvasOnly,{passive:true});
}

/* =========================================================
   ZOOM (pinch + wheel) : bounded, no stretch / no drift
   - zoom affects render transform and pointer mapping
   ========================================================= */
let ZOOM=1.0;
let zoomTarget=1.0;

  let zoomReleaseT = 0;      // 마지막 줌 입력 시점
const ZOOM_RETURN_DELAY = 0.28; // 입력 멈춘 후 대기 (초)
const ZOOM_RETURN_SPEED = 6.5;  // 복귀 체감 속도 (클수록 빠름)

const ZMIN=0.92, ZMAX=1.28;
const elZoom=document.getElementById("rb32-zoom");

function setZoomTarget(v){
  zoomTarget=clamp(v,ZMIN,ZMAX);
}
function tickZoom(dt){
  const k = 1 - Math.pow(0.001, dt * 8.0);
  ZOOM += (zoomTarget - ZOOM) * k;

  // 🔹 입력 끝난 뒤 자동 100% 복귀
  if(
    zoomTarget !== 1 &&
    (now() - zoomReleaseT) > ZOOM_RETURN_DELAY * 1000
  ){
    const backK = 1 - Math.pow(0.001, dt * ZOOM_RETURN_SPEED);
    zoomTarget += (1 - zoomTarget) * backK;
    if(Math.abs(zoomTarget - 1) < 0.002){
      zoomTarget = 1;
    }
  }

  if(Math.abs(ZOOM - zoomTarget) < 0.0004){
    ZOOM = zoomTarget;
  }

  elZoom.textContent = Math.round(ZOOM * 100) + "%";



  // === frame/canvas separation illusion (no layout break) ===
  const wrap=document.querySelector(".rb-canvas-wrap");
  if(wrap){
    const t=Math.min(1,Math.max(0,(ZOOM-1)/(ZMAX-1)));
    wrap.style.padding=Math.round(6+t*14)+"px";
  }
}


function rect(){ return cvs.getBoundingClientRect(); }
function screenToWorld(cx,cy){
  const r=rect();
  const sx=(cx-r.left)/r.width*VIEW.w;
  const sy=(cy-r.top)/r.height*VIEW.h;

  // center zoom about world center
  const cxw = LW*0.5;
  const cyw = LH*0.5;

const wx0=(sx - VIEW.ox) / VIEW.s;
const wy0=(sy - (VIEW.oy - CAM_YOFF)) / VIEW.s;  // ✅ render와 동일 기준


const wx = (wx0 - cxw) / ZOOM + cxw;
const wy = (wy0 - cyw) / ZOOM + cyw;


  return {x:clamp(wx,0,LW), y:clamp(wy,0,LH)};
}
function beginWorld(){
// RESET (잔상/누적 방지)
ctx.setTransform(1,0,0,1,0,0);

// DPR
ctx.scale(DPR,DPR);

// VIEW (고정)
ctx.translate(VIEW.ox, VIEW.oy - CAM_YOFF);






ctx.scale(VIEW.s, VIEW.s);

// ZOOM = camera only
const cxw = LW * 0.5;
const cyw = LH * 0.5;
ctx.translate(cxw, cyw);
ctx.scale(ZOOM, ZOOM);
ctx.translate(-cxw, -cyw);

}

/* pinch */
let pinchActive=false;
let pA=null, pB=null;
let pinchStartDist=0;
let pinchStartZoom=1.0;

function dist(a,b){ const dx=a.x-b.x, dy=a.y-b.y; return Math.hypot(dx,dy); }
function mid(a,b){ return {x:(a.x+b.x)/2, y:(a.y+b.y)/2}; }

// wheel zoom only when cursor over canvas
cvs.addEventListener("wheel",(e)=>{
  // 🔒 page scroll / layout 차단
  e.preventDefault();
  e.stopPropagation();

  // 🔒 게임 중일 때만
  if(!G || !G.started) return;

  const d = Math.sign(e.deltaY);
  if(d === 0) return;

  // 중앙 기준 카메라 줌
  const factor = d > 0 ? 0.94 : 1.06;

  // ❗ ZOOM 직접 변경 금지
zoomTarget = clamp(
  zoomTarget * factor,
  ZMIN,
  ZMAX
);
zoomReleaseT = now();

},{ passive:false });



/* =========================================================
   AIM POLICY (승계 + 안전 보강)
   ========================================================= */
function tier(){
  const w=Math.min(innerWidth||0,innerHeight||0);
  if(w<=520) return 0;
  if(w<=920) return 1;
  return 2;
}
function aimPolicy(ptrType){
  const t=tier();
  const touch=(ptrType==="touch")||isTouch();

  let minDeg = t===0?3.8:(t===1?4.5:5.6);
  if(touch) minDeg-=0.6;
  minDeg=clamp(minDeg,2.8,7.4);

  const warnDeg=clamp(minDeg+4.2,minDeg+3.0,15.0);

  let upLift=t===0?8:(t===1?9:11);
  if(touch) upLift-=1;
  upLift=clamp(upLift,6,12);

  return {minDeg,warnDeg,upLift};
}
function normalizeShot(dx,dy,ptrType,speed){
  if(dy>-0.01){
    dy=-Math.abs(dy||0.02);
    const L=Math.hypot(dx,dy)||1;
    dx/=L; dy/=L;
  }
  const pol=aimPolicy(ptrType);
  const elev=Math.atan2(-dy,Math.abs(dx))*180/Math.PI;
  if(elev<pol.minDeg) return {ok:false,dx,dy,elev,pol};

  const t=0.12;
  const need=pol.upLift/Math.max(160,speed*t);
  const minUp=clamp(need,0.012,0.085);

  if((-dy)<minUp){
    const sign=dx>=0?1:-1;
    const by=minUp;
    const nx=Math.sqrt(Math.max(0.0001,1-by*by));
    dx=sign*nx; dy=-by;
  }
  const elev2=Math.atan2(-dy,Math.abs(dx))*180/Math.PI;
  return {ok:true,dx,dy,elev:elev2,pol};
}

/* =========================================================
   GAME STATE
   ========================================================= */
const G={
  started:false,
  phase:"idle",
  stage:CFG.stageStart,
  score:0,
  balls:CFG.startBalls,
  baseX:Math.floor(LW*0.5),
  diff:(localStorage.getItem(LSKEY.diff)||"standard"),
  ptrType:"mouse",
  hit: 0,

  

  aim:{active:false, wx:0, wy:0, sol:null},

  ballsArr:[],
  blocks:[],
  items:[],

  gather:{active:false, stack:[], done:false, gap:CFG.gatherGapIdeal},

  magicQueue:[],
  fx:[]
};

/* ---------- UI refs ---------- */
const elStage=document.getElementById("rb32-stage");
const elScore=document.getElementById("rb32-score");
const elBalls=document.getElementById("rb32-balls");
const elAim=document.getElementById("rb32-aiminfo");
const elMode=document.getElementById("rb32-mode");
const elHint=document.getElementById("rb32-hint");
const btnStart=document.getElementById("rb32-start");
const btnNext=document.getElementById("rb32-next");

/* =========================================================
   SCORES + DATES
   ========================================================= */
function ensureToday(){
  const td=ymd();
  const last=localStorage.getItem(LSKEY.todayDate);
  if(last!==td){
    localStorage.setItem(LSKEY.todayDate,td);
    localStorage.setItem(LSKEY.todayBest,"0");
    localStorage.setItem(LSKEY.todayBestAt,td);
  }
}
function getBests(){
  ensureToday();
  return {
    today:Number(localStorage.getItem(LSKEY.todayBest)||0),
    todayAt:localStorage.getItem(LSKEY.todayBestAt)||ymd(),
    all:Number(localStorage.getItem(LSKEY.allBest)||0),
    allAt:localStorage.getItem(LSKEY.allBestAt)||"—"
  };
}
function pushHist(entry){
  let arr=[];
  try{ arr=JSON.parse(localStorage.getItem(LSKEY.hist)||"[]"); }catch(e){ arr=[]; }
  arr.unshift(entry);
  arr=arr.slice(0,10);
  try{ localStorage.setItem(LSKEY.hist,JSON.stringify(arr)); }catch(e){}
}
function syncPills(liveScore){
  const b=getBests();
  document.getElementById("rb32-today").textContent=fmt(b.today);
  document.getElementById("rb32-all").textContent=fmt(b.all);
  document.getElementById("rb32-live").textContent=fmt(liveScore);

  document.getElementById("rb32-today-date").textContent=b.todayAt||ymd();
  document.getElementById("rb32-all-date").textContent=b.all?(""+(b.allAt||"—")):"—";
}
function updateBestsIfNeeded(score,stage){
  ensureToday();
  const td=ymd();
  const t=Number(localStorage.getItem(LSKEY.todayBest)||0);
  const a=Number(localStorage.getItem(LSKEY.allBest)||0);

  let cheer=null;

  if(score>t){
    localStorage.setItem(LSKEY.todayBest,String(score));
    localStorage.setItem(LSKEY.todayBestAt,td);
    cheer = cheer || "🎉 Today Best Updated!";
  }
  if(score>a){
    localStorage.setItem(LSKEY.allBest,String(score));
    localStorage.setItem(LSKEY.allBestAt,td);
    cheer = "🏆 New All-time Record!";
  }
  pushHist({d:td, s:score, st:stage, m:G.diff});

  if(cheer){
    SFX.pop(); vib(22);
    toast(cheer, 1200);
  }
}

/* =========================================================
   UI sync (CTA single-source)
   ========================================================= */
function syncUI(){
  // CTA policy: ONLY ONE visible
  if(G.phase==="idle"){
    btnStart.style.display="inline-flex";
    btnNext.style.display="none";
  }else if(G.phase==="between"){
    btnStart.style.display="none";
    btnNext.style.display="inline-flex";
  }else{
    btnStart.style.display="none";
    btnNext.style.display="none";
  }

  // Top HUD: Balls (single source)
  const elBallsHUD = document.getElementById("rb32-balls-hud");
  if(elBallsHUD){
    elBallsHUD.textContent = "B x " + safeText(G.balls);
  }
  
const elHitHUD = document.getElementById("rb32-hit-hud");
if(elHitHUD){
  // 숫자 천단위 콤마
  elHitHUD.textContent = "Hit x " + Number(G.hit).toLocaleString();

  // 🎯 milestone color (ONE-TIME feedback)
  elHitHUD.classList.remove(
    "hit-m1k","hit-m10k","hit-m100k","hit-m1m"
  );

  if(G.hit >= 1_000_000){
    elHitHUD.classList.add("hit-m1m");
  }else if(G.hit >= 100_000){
    elHitHUD.classList.add("hit-m100k");
  }else if(G.hit >= 10_000){
    elHitHUD.classList.add("hit-m10k");
  }else if(G.hit >= 1_000){
    elHitHUD.classList.add("hit-m1k");
  }
}




  // Score / Mode
  elScore.textContent = safeText(fmt(G.score));
  elMode.textContent  = safeText("Mode: " + preset(G.diff).label);
  syncPills(G.score);

  // Hint
  if(!G.started){
    elHint.textContent = "Choose difficulty ㅣ Tap Start";
    elHint.style.opacity = "1";
    elHint.style.transform = "translateY(0)";
    elHint.style.pointerEvents = "auto";
    btnStart.classList.add("rb32-pulse");
  }else{
    elHint.textContent = "Drag to aim ㅣ Release to shoot";
    elHint.style.opacity = "0";
    elHint.style.transform = "translateX(-50%) translateY(-6px)";
    elHint.style.pointerEvents = "none";
    btnStart.classList.remove("rb32-pulse");
  }

  btnNext.disabled = !(G.phase==="between");
  btnNext.classList.toggle("rb32-pulse", G.phase==="between");
  document.documentElement.classList.toggle("rb32-between", G.phase==="between");


}
  
  function updateHitHUD(){
  const elHitHUD = document.getElementById("rb32-hit-hud");
  if(elHitHUD){
    elHitHUD.textContent = "Hit x " + fmtNum(G.hit);

  }
}
  
  function fmtNum(n){
  return n.toLocaleString("en-US");
}
  
  // [ADD] Hit milestone color (instant)
function updateHitColor(){
  const elHitHUD = document.getElementById("rb32-hit-hud");
  if(!elHitHUD) return;

  elHitHUD.classList.remove(
    "hit-m1k","hit-m10k","hit-m100k","hit-m1m"
  );

  if(G.hit >= 1_000_000){
    elHitHUD.classList.add("hit-m1m");
  }else if(G.hit >= 100_000){
    elHitHUD.classList.add("hit-m100k");
  }else if(G.hit >= 10_000){
    elHitHUD.classList.add("hit-m10k");
  }else if(G.hit >= 1_000){
    elHitHUD.classList.add("hit-m1k");
  }
}




syncUI();

/* =========================================================
   SNAPSHOT
   ========================================================= */
function snapshot(){
  return {
    v:"3.2",
    stage:G.stage, score:G.score, hit:G.hit, balls:G.balls, baseX:G.baseX, diff:G.diff,
    blocks:G.blocks.map(b=>({c:b.c,r:b.r,hp:b.hp,mx:b.mx})),
    items:G.items.map(it=>({c:it.c,r:it.r,t:it.t}))
  };
}
function applySnap(s){
  if(!s || s.v!=="3.2") return false;
  G.stage=clamp(Number(s.stage||CFG.stageStart),1,999999);
  G.score=clamp(Number(s.score||0),0,999999999);
  G.hit=clamp(Number(s.hit||0),0,999999999); // backward compatible with v3.2 saves
  G.balls=clamp(Number(s.balls||CFG.startBalls),1,999);
  G.baseX=clamp(Number(s.baseX||Math.floor(LW*0.5)),WALL,LW-WALL);
  G.diff=(s.diff && DIFF[s.diff])?s.diff:"standard";
  localStorage.setItem(LSKEY.diff,G.diff);

  G.blocks=[];
  (s.blocks||[]).forEach(bb=>{
    const c=clamp(Number(bb.c||0),0,COLS-1);
    const r=clamp(Number(bb.r||0),0,999);
    const hp=clamp(Number(bb.hp||1),1,99999);
    const mx=clamp(Number(bb.mx||hp),1,99999);
    G.blocks.push({c,r,hp,mx});
  });

  G.items=[];
  (s.items||[]).forEach(ii=>{
    const c=clamp(Number(ii.c||0),0,COLS-1);
    const r=clamp(Number(ii.r||0),0,999);
    const t=String(ii.t||"plus");
    G.items.push({c,r,t, _used:false});
  });

  G.ballsArr=[];
  G.aim.active=false; G.aim.sol=null;
  G.gather.active=false; G.gather.stack=[]; G.gather.done=false;

  G.started=true;
  G.phase="standby";
  syncUI();
  return true;
}
let __lastSaveT=0;
function saveState(){
  const t=now();
  if(t-__lastSaveT<650) return;
  __lastSaveT=t;
  try{ localStorage.setItem(LSKEY.state, JSON.stringify(snapshot())); }catch(e){}
}
function loadState(){
  const sp=new URLSearchParams(location.search);
  const s=sp.get("s");
  if(s){
    try{
      const obj=JSON.parse(atob(s));
      if(applySnap(obj)) return true;
    }catch(e){}
  }
  try{
    const raw=localStorage.getItem(LSKEY.state);
    if(raw){
      const obj=JSON.parse(raw);
      if(applySnap(obj)) return true;
    }
  }catch(e){}
  return false;
}

/* =========================================================
   BOARD GEN
   ========================================================= */
const randInt=(a,b)=>Math.floor(Math.random()*(b-a+1))+a;
const shuffle=a=>{ for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; } return a; };

function spawnRow(){
  const p=preset(G.diff);
  const cols=[...Array(COLS)].map((_,i)=>i);
  shuffle(cols);

  const n=randInt(p.spawn[0],p.spawn[1]);
  const baseHP=Math.ceil((G.stage + (G.balls*0.9))*p.hpMul);

  const bump=Math.ceil(3*p.hpMul);

  for(let i=0;i<n;i++){
    const c=cols[i];
    let hp=clamp(randInt(baseHP, baseHP+bump),1,99999);
    G.blocks.push({c,r:0,hp,mx:hp});
  }

  // ✅ 아이템은 "브릭 없는 칸"에서만 생성 (겹침/상속 이슈 원천 차단)
  const usedBlockCols = new Set(cols.slice(0, n)); // 이번 줄에서 브릭이 생성된 컬럼들
  const usedItemCols  = new Set();                 // plus/magic 아이템끼리도 겹치지 않게

  function pickEmptyCol(){
    // 1) 우선: 이번 줄에서 브릭이 없는 컬럼 중에서 뽑기
    const candidates = [];
    for(let c=0;c<COLS;c++){
      if(!usedBlockCols.has(c) && !usedItemCols.has(c)) candidates.push(c);
    }
    if(candidates.length){
      return candidates[randInt(0, candidates.length-1)];
    }
    // 2) fallback: 정말 꽉 찼으면(희박) 아이템끼리만이라도 안 겹치게 랜덤
    for(let k=0;k<12;k++){
      const c=randInt(0,COLS-1);
      if(!usedItemCols.has(c)) return c;
    }
    return randInt(0,COLS-1);
  }

  if(Math.random() < p.plus * 0.7){
    const c = pickEmptyCol();
    usedItemCols.add(c);
    G.items.push({c, r:0, t:"plus", _used:false});
  }

// 🔹 Magic item spawn (global +20% boost applied)
if(Math.random() < (p.magic * MAGIC_GLOBAL_BOOST) * 0.7){
  const c = pickEmptyCol();
  usedItemCols.add(c);
  const types = ["vfire","hfire","cross"];
  G.items.push({
    c,
    r: 0,
    t: types[randInt(0, types.length - 1)],
    _used: false
  });
}


}
function dropAll(){
  G.blocks.forEach(b=>b.r++);
  G.items.forEach(it=>it.r++);
}
function gridXY(c,r){ return {x:c*CELL, y:TOP + r*CELL}; }
function itemWorld(it){
  const p=gridXY(it.c,it.r);
  return {x:p.x+CELL/2, y:p.y+CELL/2};
}
function isGameOver(){
  for(const b of G.blocks){
    const y=TOP + b.r*CELL;
    if(y + CELL >= BASE_Y - 6) return true;
  }
  return false;
}

/* =========================================================
   START / RESET
   ========================================================= */
function hardReset(){
  G.started=false;
  G.phase="idle";
  G.stage=CFG.stageStart;
  G.score=0;
  G.hit=0;                 // ✅ ADD
  G.balls=CFG.startBalls;
  G.baseX=Math.floor(LW*0.5);

  G.ballsArr=[];
  G.blocks=[];
  G.items=[];
  G.aim.active=false; G.aim.sol=null;

  G.gather.active=false; G.gather.stack=[]; G.gather.done=false;
  G.magicQueue.length=0;
  G.fx.length=0;

  try{ localStorage.removeItem(LSKEY.state); }catch(e){}
  syncUI();
}

function beginRun(){
  G.started=true;
  G.phase="standby";
  G.score=0;
  G.hit=0;                 // ✅ ADD
  G.stage=CFG.stageStart;
  G.balls=CFG.startBalls;
  G.baseX=Math.floor(LW*0.5);

  G.ballsArr=[];
  G.blocks=[];
  G.items=[];
  G.aim.active=false; G.aim.sol=null;

  G.gather.active=false; G.gather.stack=[]; G.gather.done=false;

  // initial rows for stageStart feel
  spawnRow(); dropAll();
  spawnRow();

  toast("Drag to aim ㅣ Release to shoot", 1100);
  syncUI();
  saveState();
}


/* =========================================================
   DIFF buttons
   ========================================================= */
document.querySelectorAll(".rb32-dbtn").forEach(b=>{
  b.addEventListener("click",()=>{
    if(G.started) return toast("Difficulty locked during run",900);
    document.querySelectorAll(".rb32-dbtn").forEach(x=>x.classList.remove("active"));
    b.classList.add("active");
    G.diff=b.getAttribute("data-d")||"standard";
    localStorage.setItem(LSKEY.diff,G.diff);
    elMode.textContent="Mode: "+preset(G.diff).label;
    vib(12);
  },{passive:true});
});

/* =========================================================
   CONTROLS (SAFE v3.2) — FINAL (FIXED)
   ========================================================= */

// 🔧 Game Over 후 재시작 대기 상태로 만드는 전용 리셋
function resetForNextRun(){
  G.started = false;
  G.phase   = "idle";

  G.hit = 0;               // ✅ ADD : Hit 카운터 초기화

  G.ballsArr = [];
  G.blocks   = [];
  G.items    = [];
  G.magicQueue.length = 0;
  G.fx.length = 0;

  G.aim.active = false;
  G.aim.sol = null;
  G.gather.active = false;
  G.gather.stack = [];
  G.gather.done = false;

  syncUI();
}


// 🔴 Game Over 공통 처리 (유일한 진입점)
function handleGameOver(){
  // 🔒 중복 호출 방지
  if(window.__rb32_go_lock) return;
  window.__rb32_go_lock = true;

  updateBestsIfNeeded(G.score, G.stage);
  saveState();
  initAdsLazy();

  // Stage 3 미만: 광고 없음
  if(G.stage < 3){
    openGameOver();
    resetForNextRun();
    window.__rb32_go_lock = false;
    return;
  }

  // ▶ Game Over count
  let go = Number(localStorage.getItem(LSKEY.goCount) || 0);
  go += 1;
  localStorage.setItem(LSKEY.goCount, String(go));

  const everyTwo = (go % 2 === 0);

  let adCount = Number(
    sessionStorage.getItem(LSKEY.adSessionCount) || 0
  );
  const underCap = adCount < 5;

  // ✅ 2번 Game Over마다 1번 광고 (연출만)
  if(everyTwo && underCap){
    sessionStorage.setItem(
      LSKEY.adSessionCount,
      String(adCount + 1)
    );

    // 0.6초 후 광고 강조
    setTimeout(()=>{
      showInterstitialAd();
    }, 600);

    // 2.1초 후 결과 화면 + 리셋
    setTimeout(()=>{
      openGameOver();
      resetForNextRun();
      window.__rb32_go_lock = false;
    }, 2100);

    return;
  }

  // ▶ 광고 없는 경우
  openGameOver();
  resetForNextRun();
  window.__rb32_go_lock = false;
}

// ▶ Start 버튼
btnStart.addEventListener("click",()=>{
  vib(16);
  if(!G.started){
    beginRun();
  }
});

// ▶ Next Turn 버튼
btnNext.addEventListener("click",()=>{
  if(G.phase!=="between") return;

  G.magicQueue.length = 0;
  vib(14);
  SFX.next();

  // ▶ 다음 턴 진행
  G.stage++;
  dropAll();
  spawnRow();

  // 🔴 다음 턴 진입 전에 Game Over 체크
  if(isGameOver()){
    handleGameOver();
    return;
  }

  G.phase="standby";
  G.aim.active=false;
  G.aim.sol=null;
  G.gather.active=false;
  G.gather.stack=[];
  G.gather.done=false;

  syncUI();
  saveState();
});

/* =========================================================
   SHARE / NEW GAME
   ========================================================= */

document.getElementById("rb32-copy").addEventListener("click",()=>{
  try{
    const url = location.origin + location.pathname + "?s=" + btoa(JSON.stringify(snapshot()));
    navigator.clipboard.writeText(url);
    toast("Link copied",980);
    vib(10);
  }catch(e){
    toast("Copy failed",980);
  }
});

document.getElementById("rb32-share").addEventListener("click",()=>{
  try{
    const url = location.origin + location.pathname + "?s=" + btoa(JSON.stringify(snapshot()));
    if(navigator.share){
      navigator.share({ title:"Relax Brick Balls", url });
    }else{
      navigator.clipboard.writeText(url);
    }
    vib(10);
    toast("Ready to share",900);
  }catch(e){
    toast("Share failed",980);
  }
});

document.getElementById("rb32-new").addEventListener("click",()=>{
  vib(14);
  hardReset();          // 수동 New Game은 전체 리셋
  toast("New game ready",980);
});


/* =========================================================
   MODAL (My Board) — FINAL STABLE
   ========================================================= */

const modal = document.getElementById("rb32-modal");
document.getElementById("rb32-board")
  .addEventListener("click",()=>{ vib(10); openBoard(); });

document.getElementById("rb32-close")
  .addEventListener("click",()=>{ modal.hidden=true; });

modal.addEventListener("click",(e)=>{
  if(e.target===modal) modal.hidden=true;
});

document.getElementById("rb32-clear").addEventListener("click",()=>{
  vib(12);
  localStorage.setItem(LSKEY.todayBest,"0");
  localStorage.setItem(LSKEY.todayBestAt,ymd());
  localStorage.setItem(LSKEY.allBest,"0");
  localStorage.setItem(LSKEY.allBestAt,"—");
  localStorage.setItem(LSKEY.hist,"[]");
  openBoard();
  syncPills(G.score);
  toast("Stats cleared",980);
});

function openBoard(){
  // 🔓 광고 강조 상태 해제 (가장 먼저)
  if(typeof window.__rb32_afterAd === "function"){
    const fn = window.__rb32_afterAd;
    window.__rb32_afterAd = null;
    try{ fn(); }catch(e){}
  }

  ensureToday();
  const b = getBests();

  document.getElementById("rb32-m-today").textContent = fmt(b.today);
  document.getElementById("rb32-m-today-date").textContent = b.todayAt||ymd();
  document.getElementById("rb32-m-all").textContent = fmt(b.all);
  document.getElementById("rb32-m-all-date").textContent =
    b.all ? ("Best on "+(b.allAt||"—")) : "—";

  let h=[];
  try{ h=JSON.parse(localStorage.getItem(LSKEY.hist)||"[]"); }catch(e){}

  document.getElementById("rb32-m-hist").textContent =
    h.length ? h.slice(0,6).map(x=>`${x.d} ㅣ ${x.s} (st${x.st}) ㅣ ${x.m}`).join(" ㅣ ") : "—";

  const max=Math.max(1,b.today,b.all,G.score);
  const pct=v=>Math.round((v/max)*100);

  document.getElementById("rb32-bt").style.width=pct(b.today)+"%";
  document.getElementById("rb32-ba").style.width=pct(b.all)+"%";
  document.getElementById("rb32-bl").style.width=pct(G.score)+"%";
  document.getElementById("rb32-btv").textContent=fmt(b.today);
  document.getElementById("rb32-bav").textContent=fmt(b.all);
  document.getElementById("rb32-blv").textContent=fmt(G.score);

  modal.hidden=false;
}

// Game Over entry
function openGameOver(){
  openBoard();

  const title = document.querySelector(".mhead strong");
  if(title){
    title.innerHTML = `Game Over <span class="rb32-go-label">ㅣ Your Stats</span>`;
  }

  toast("Game Over", 1200);
}


/* =========================================================
   Ad Highlight (Policy-Safe Interstitial-Like)
   ========================================================= */

function showInterstitialAd(){ /* legacy ad attention effect intentionally removed */ }



/* =========================================================
   INPUT (aim + pinch)
   ========================================================= */
let down=false, pointerId=null;
function aimSolve(worldX, worldY){
  const ax=G.baseX, ay=BASE_Y;
  const dx=worldX-ax, dy=worldY-ay;
  const L=Math.hypot(dx,dy)||1;
  let nx=dx/L, ny=dy/L;

  const p=preset(G.diff);
  const speed=CFG.baseSpeed*p.speedMul;
  const nrm=normalizeShot(nx,ny,G.ptrType,speed);
  return {ax,ay, raw:{nx,ny}, ...nrm, speed};
}

function onDown(e){
  if(!G.started) return;
  if(G.phase!=="standby") return;

  const pt=e.pointerType||"mouse";
  G.ptrType=pt;

  // pinch tracking
  if(pt==="touch"){
    const t={id:e.pointerId, x:e.clientX, y:e.clientY};
    if(!pA) pA=t;
    else if(!pB) pB=t;

    if(pA && pB){
      pinchActive=true;
      pinchStartDist=dist(pA,pB);
      pinchStartZoom=zoomTarget;
      // keep aiming off during pinch
      G.aim.active=false; G.aim.sol=null;
      return;
    }
  }

  const w=screenToWorld(e.clientX,e.clientY);
  down=true; pointerId=e.pointerId; cvs.setPointerCapture(pointerId);
  G.aim.active=true;
  G.aim.wx=w.x; G.aim.wy=w.y;
  G.aim.sol=aimSolve(w.x,w.y);
  vib(8);
}
function onMove(e){
  const pt=e.pointerType||"mouse";

  if(pt==="touch"){
    if(pA && pA.id===e.pointerId){ pA.x=e.clientX; pA.y=e.clientY; }
    if(pB && pB.id===e.pointerId){ pB.x=e.clientX; pB.y=e.clientY; }

    if(pinchActive && pA && pB){
      const d0=pinchStartDist||1;
      const d1=dist(pA,pB);
      const ratio=d1/d0;
      // bounded, stable
      setZoomTarget(pinchStartZoom*ratio);
      zoomReleaseT = now();

      return;
    }
  }

  if(!down||pointerId!==e.pointerId) return;
  const w=screenToWorld(e.clientX,e.clientY);
  G.aim.wx=w.x; G.aim.wy=w.y;
  G.aim.sol=aimSolve(w.x,w.y);
  const s=G.aim.sol;
  elAim.textContent = s.ok ? `Aim: ${s.elev.toFixed(1)}\u00B0` : `Aim: ${s.elev.toFixed(1)}\u00B0 (too low)`;
}
function onUp(e){
  const pt=e.pointerType||"mouse";

  if(pt==="touch"){
    if(pA && pA.id===e.pointerId) pA=null;
    if(pB && pB.id===e.pointerId) pB=null;
    if(pinchActive && !(pA && pB)){
      pinchActive=false;
    }
  }

  if(!down||pointerId!==e.pointerId) return;
  down=false;
  try{ if(pointerId!==null) cvs.releasePointerCapture(pointerId);}catch(_){}
  pointerId=null;

  if(!G.aim.sol || !G.aim.sol.ok){
    SFX.warn(); vib(20);
    toast("Raise the angle a bit",980);
    G.aim.active=false;
    G.aim.sol=null;
    elAim.textContent="Aim: \u2014";
    return;
  }

  // single source fire
  fireShot(G.aim.sol.dx, G.aim.sol.dy, G.aim.sol.speed);

  G.aim.active=false;
  G.aim.sol=null;
  elAim.textContent="Aim: \u2014";
}
cvs.addEventListener("pointerdown",onDown,{passive:true});
cvs.addEventListener("pointermove",onMove,{passive:true});
cvs.addEventListener("pointerup",onUp,{passive:true});
cvs.addEventListener("pointercancel",onUp,{passive:true});

/* =========================================================
   ITEMS + MAGIC FX
   ========================================================= */
function collectMagicCells(kind, ic, ir){
  const cells=[];
  for(const b of G.blocks){
    if(b.hp<=0) continue;
    if(kind==="vfire" && b.c!==ic) continue;
    if(kind==="hfire" && b.r!==ir) continue;
    if(kind==="cross" && !(b.c===ic || b.r===ir)) continue;
    cells.push({c:b.c, r:b.r});
    if(cells.length>=42) break;
  }
  return cells;
}
function addFX(fx){
  G.fx.push(fx);
  if(G.fx.length>CFG.fxMax) G.fx.splice(0, G.fx.length-CFG.fxMax);
}
function addMagicFX(kind, ic, ir, cells){
  const t0=now();
  // lasers / shockwave + particles
  addFX({type:"magic", kind, ic, ir, t0, dur:560, cells});
  // burst particles
  const p=gridXY(ic,ir);
  const cx=p.x+CELL/2, cy=p.y+CELL/2;
  const n= (kind==="cross") ? 18 : 14;
  for(let i=0;i<n;i++){
    const ang=Math.random()*Math.PI*2;
    const sp=randInt(180,360)*(kind==="cross"?1.05:1.0);
    addFX({
      type:"p",
      t0, dur:520,
      x:cx, y:cy,
      vx:Math.cos(ang)*sp,
      vy:Math.sin(ang)*sp - 120,
      g:560,
      r:randInt(2,4),
      a:1
    });
  }
}
function hitItem(ball){
for(const it of G.items){
  if(it.dead || it._used) continue;

    const iw=itemWorld(it);
    const rr=(it.t==="plus") ? 10 : 11;
    const dx=ball.x-iw.x, dy=ball.y-iw.y;
if(dx*dx+dy*dy < (rr+5)*(rr+5)){
  // 🔒 멀티볼 동시 히트 가드 (프레임 락)
  it._used = true;

  if(it.t==="plus"){
    // 🔹 PLUS: 1회 히트 즉시 소멸
    G.balls++;
    SFX.plus();
    vib(14);
    toast("+1 Ball",780);
    addFX({
      type:"spark",
      t0:now(),
      dur:260,
      x:iw.x,
      y:iw.y
    });

    it.dead = true;
    return;
  }

  // 🔹 MAGIC: 1회 히트 즉시 발동 + 즉시 소멸
  const kind = (it.t==="vfire" || it.t==="hfire") ? it.t : "cross";
  const cells = collectMagicCells(kind, it.c, it.r);

  addMagicFX(kind, it.c, it.r, cells);
  G.magicQueue.push({
    kind: kind,
    ic: it.c,
    ir: it.r
  });
  
  
// 🔧 [ADD] 즉시 매직 효과 적용 (턴 종료 대기 제거)
applyMagicQueueOnce();

  SFX.brk();
  vib(22);
  toast("Magic!",820);

  it.dead = true;
  return;
}


  }
}
function cleanupAfterShot(){
  G.blocks = G.blocks.filter(b=>b.hp>0 && !b.__dead);
  G.items  = G.items.filter(it=>!it.dead);
}


/* =========================================================
   SHOT / PHYSICS (anti pass-through)
   - continuous sweep vs expanded AABB
   - substeps + limited collisions
   ========================================================= */
function fireShot(dx,dy,speed){
  if(G.phase!=="standby") return;
  G.phase="shot";
  syncUI();

  SFX.shoot(); vib(18);

  const p=preset(G.diff);
  const gap=p.gap;

  G.ballsArr=[];
  const startX=G.baseX;
  const startY=BASE_Y;

  for(let i=0;i<G.balls;i++){
G.ballsArr.push({
  x:startX,y:startY,
  vx:dx*speed, vy:dy*speed,
  r:BALL_R,
  delay:i*gap,
  alive:true,
  hitSet: new Set() // 🔒 이 공이 이번 프레임에 이미 친 블록
});

  }
}

function rayAABB(ax,ay, vx,vy, x1,y1,x2,y2){
  let tmin=0, tmax=1;

  if(Math.abs(vx)<1e-9){
    if(ax<x1 || ax>x2) return null;
  }else{
    const inv=1/vx;
    let t1=(x1-ax)*inv;
    let t2=(x2-ax)*inv;
    if(t1>t2){ const tmp=t1;t1=t2;t2=tmp; }
    tmin=Math.max(tmin,t1);
    tmax=Math.min(tmax,t2);
    if(tmin>tmax) return null;
  }

  if(Math.abs(vy)<1e-9){
    if(ay<y1 || ay>y2) return null;
  }else{
    const inv=1/vy;
    let t1=(y1-ay)*inv;
    let t2=(y2-ay)*inv;
    if(t1>t2){ const tmp=t1;t1=t2;t2=tmp; }
    tmin=Math.max(tmin,t1);
    tmax=Math.min(tmax,t2);
    if(tmin>tmax) return null;
  }

  // ✅ 붙음(경계/박스 내부 시작) 방지: t=0 또는 극소 t는 충돌로 취급하지 않음
  if(tmin <= 1e-5) return null;

  return tmin;
}


function sweepBall(ball, dt){
  const dx=ball.vx*dt;
  const dy=ball.vy*dt;

  let bestT=1;
  let hit=null;

  // walls (expanded by r)
  // left/right
  if(dx<0){
    const t=( (WALL+ball.r) - ball.x ) / dx;
    if(t>=0 && t<bestT) { bestT=t; hit={type:"wall", nx:1, ny:0}; }
  }else if(dx>0){
    const t=( (LW-WALL-ball.r) - ball.x ) / dx;
    if(t>=0 && t<bestT) { bestT=t; hit={type:"wall", nx:-1, ny:0}; }
  }
  // top
  if(dy<0){
    const t=( (TOP+ball.r) - ball.y ) / dy;
    if(t>=0 && t<bestT) { bestT=t; hit={type:"wall", nx:0, ny:1}; }
  }

  // blocks (expanded AABB by ball.r)
for(const b of G.blocks){
  if(b.hp<=0 || b.__dead) continue; // 🔒 매직으로 죽은 블록 즉시 제외
  if(b.__hit) continue;


    const p=gridXY(b.c,b.r);
    const x1=p.x - ball.r;
    const y1=p.y - ball.r;
    const x2=p.x + CELL + ball.r;
    const y2=p.y + CELL + ball.r;

    const t=rayAABB(ball.x, ball.y, dx, dy, x1,y1,x2,y2);
    if(t===null) continue;
    if(t>=0 && t<bestT){
      // compute normal by checking which slab was hit (approx using impact point)
      const ix=ball.x + dx*t;
      const iy=ball.y + dy*t;
      // distances to expanded faces
      const dl=Math.abs(ix - x1), dr=Math.abs(ix - x2);
      const dtp=Math.abs(iy - y1), db=Math.abs(iy - y2);
      const m=Math.min(dl,dr,dtp,db);
      let nx=0, ny=0;
      if(m===dl) nx=1;
      else if(m===dr) nx=-1;
      else if(m===dtp) ny=1;
      else ny=-1;
      bestT=t;
      hit={type:"block", b, nx, ny};
    }
  }

  // move to impact
  ball.x += dx*bestT;
  ball.y += dy*bestT;

  return {hit, remain:1-bestT};
}

function reflect(ball, nx, ny){
  const vdot = ball.vx*nx + ball.vy*ny;
  ball.vx = ball.vx - 2*vdot*nx;
  ball.vy = ball.vy - 2*vdot*ny;

  // ✅ 분리(epsilon) 강화: 반경 기반으로 충분히 떼어냄(붙음/연타 방지)
const sep = Math.max(0.85, ball.r * 0.28); // overlap 방지 최소 분리
ball.x += nx*sep;
ball.y += ny*sep;
;
}


function applyMagicQueueOnce(){
  if(!G.magicQueue.length) return;

  for(const m of G.magicQueue){

    if(m.kind==="vfire"){
      G.blocks.forEach(b=>{
        if(b.c===m.ic){
          b.hp = 0;
          b.__dead = true; // 🔒 즉시 충돌 제외
        }
      });

    }else if(m.kind==="hfire"){
      G.blocks.forEach(b=>{
        if(b.r===m.ir){
          b.hp = 0;
          b.__dead = true; // 🔒 즉시 충돌 제외
        }
      });

    }else{ // cross
      G.blocks.forEach(b=>{
        if(b.c===m.ic || b.r===m.ir){
          b.hp = 0;
          b.__dead = true; // 🔒 즉시 충돌 제외
        }
      });
    }

  }

  G.magicQueue.length = 0;
}


function startGather(){
  G.phase="gather";
  G.gather.active=true;
  G.gather.done=false;

  const arr=[...G.ballsArr].filter(b=>b).map(b=>b);
  // order for “조르륵”
  arr.sort((A,B)=>(B.y-A.y)||(A.x-B.x));

  // new baseX: average landing x (stable)
  const avg = arr.reduce((s,b)=>s+b.x,0)/Math.max(1,arr.length);
  G.baseX=clamp(avg, WALL+8, LW-WALL-8);

  // Elastic Column: compute safe gap
  const maxStackH = (BASE_Y - TOP - CFG.gatherSafeMargin);
  const idealGap = CFG.gatherGapIdeal;
  const needH = arr.length * idealGap;
  let gap = idealGap;
  if(needH > maxStackH){
    gap = maxStackH / Math.max(1,arr.length);
  }
  gap = clamp(gap, CFG.gatherGapMin, idealGap);
  G.gather.gap = gap;

  // assign targets
  arr.forEach((b,idx)=>{
    b.tx=G.baseX;
    b.ty=BASE_Y - idx*gap;
    // 절대 TOP 침범 방지(최종 스냅 안전장치)
    if(b.ty < TOP + 8) b.ty = TOP + 8;
    b.t=0;
  });

  G.gather.stack = arr;
}

/* =========================================================
   DRAW helpers
   ========================================================= */
function roundRect(x,y,w,h,r){
  const rr=Math.min(r,w/2,h/2);
  ctx.beginPath();
  ctx.moveTo(x+rr,y);
  ctx.arcTo(x+w,y,x+w,y+h,rr);
  ctx.arcTo(x+w,y+h,x,y+h,rr);
  ctx.arcTo(x,y+h,x,y,rr);
  ctx.arcTo(x,y,x+w,y,rr);
  ctx.closePath();
}
function blockColors(hp,mx){
  const r=mx?hp/mx:1;
  if(r>0.75) return ["#c4b5fd","#a78bfa"];
  if(r>0.50) return ["#93c5fd","#60a5fa"];
  if(r>0.25) return ["#86efac","#22c55e"];
  return ["#fdba74","#fb923c"];
}

/* =========================================================
   Reflect preview (wall + block, 1 hit)
   ========================================================= */
function calcReflectPath(ax, ay, dx, dy, maxLen){
  let t = Infinity;
  let rdx = dx, rdy = dy;

  if(dx < 0){
    const tt = (WALL - ax) / dx;
    if(tt > 0 && tt < t) t = tt;
  }
  if(dx > 0){
    const tt = (LW - WALL - ax) / dx;
    if(tt > 0 && tt < t) t = tt;
  }
  if(dy < 0){
    const tt = (TOP - ay) / dy;
    if(tt > 0 && tt < t) t = tt;
  }

  if(t === Infinity || t * Math.hypot(dx,dy) > maxLen){
    return [{x:ax,y:ay},{x:ax + dx*maxLen, y:ay + dy*maxLen}];
  }

  const rx = ax + dx*t;
  const ry = ay + dy*t;

  if(rx <= WALL+0.5 || rx >= LW-WALL-0.5) rdx *= -1;
  if(ry <= TOP+0.5) rdy *= -1;

  const remain = maxLen - t*Math.hypot(dx,dy);
  return [{x:ax,y:ay},{x:rx,y:ry},{x:rx + rdx*remain, y:ry + rdy*remain}];
}
function calcReflectPathWithBlocks(ax, ay, dx, dy, maxLen){
  // ✅ 실제 물리 sweepBall과 동일한 충돌 판정 사용
  const fakeBall = {
    x: ax,
    y: ay,
    vx: dx * maxLen,
    vy: dy * maxLen,
    r: BALL_R
  };

  const res = sweepBall(fakeBall, 1.0);

  // 충돌 없음 → 벽 기준 반사
  if(!res.hit){
    return calcReflectPath(ax, ay, dx, dy, maxLen);
  }

  // 충돌 지점
  const hx = fakeBall.x;
  const hy = fakeBall.y;

  // 반사 벡터 (실제 reflect 수식과 동일)
  const nx = res.hit.nx;
  const ny = res.hit.ny;

  const vdot = dx * nx + dy * ny;
  const rdx = dx - 2 * vdot * nx;
  const rdy = dy - 2 * vdot * ny;

  const usedLen = Math.hypot(hx - ax, hy - ay);
  const remain = Math.max(0, maxLen - usedLen);

  return [
    {x: ax, y: ay},
    {x: hx, y: hy},
    {x: hx + rdx * remain, y: hy + rdy * remain}
  ];
}


/* =========================================================
   DRAW
   ========================================================= */
function drawBG(){
  // ❌ reset / clear 절대 금지
  const g=ctx.createLinearGradient(0,0,0,LH);
  g.addColorStop(0,"#f8fafc");
  g.addColorStop(1,"#eef2ff");
  ctx.fillStyle=g;
  ctx.fillRect(0,0,LW,LH);

  // top line
  ctx.strokeStyle="rgba(15,23,42,.12)";
  ctx.lineWidth=1;
  ctx.beginPath();
  ctx.moveTo(0,TOP+0.5);
  ctx.lineTo(LW,TOP+0.5);
  ctx.stroke();

  // baseline
  ctx.strokeStyle="rgba(15,23,42,.20)";
  ctx.beginPath();
  ctx.moveTo(0,BASE_Y+0.5);
  ctx.lineTo(LW,BASE_Y+0.5);
  ctx.stroke();


  // top line
  ctx.strokeStyle="rgba(15,23,42,.12)";
  ctx.lineWidth=1;
  ctx.beginPath(); ctx.moveTo(0,TOP+0.5); ctx.lineTo(LW,TOP+0.5); ctx.stroke();

  // baseline
  ctx.strokeStyle="rgba(15,23,42,.20)";
  ctx.beginPath(); ctx.moveTo(0,BASE_Y+0.5); ctx.lineTo(LW,BASE_Y+0.5); ctx.stroke();
}
function drawSoftGrid(){
  ctx.save();
  ctx.globalAlpha=CFG.gridSoft;
  ctx.strokeStyle=`rgba(15,23,42,${CFG.gridAlpha})`;
  ctx.lineWidth=1;

  for(let x=CELL; x<LW; x+=CELL){
    ctx.beginPath();
    ctx.moveTo(x+0.5, TOP);
    ctx.lineTo(x+0.5, LH);
    ctx.stroke();
  }
  for(let y=TOP+CELL; y<LH; y+=CELL){
    ctx.beginPath();
    ctx.moveTo(0, y+0.5);
    ctx.lineTo(LW, y+0.5);
    ctx.stroke();
  }
  ctx.restore();
}
function drawStandbyCenterLine(){
  if(!G.started) return;
  if(G.phase!=="standby") return;
  ctx.save();
  ctx.globalAlpha=0.22;
  ctx.strokeStyle="rgba(15,23,42,.70)";
  ctx.setLineDash([6,6]);
  ctx.lineWidth=1.5;
  ctx.beginPath();
  ctx.moveTo(G.baseX+0.5, TOP);
  ctx.lineTo(G.baseX+0.5, BASE_Y);
  ctx.stroke();
  ctx.restore();
}
function drawBlocks3D(){
  const t=now();
  for(const b of G.blocks){
    if(b.hp<=0) continue;
    const p=gridXY(b.c,b.r);
    const x=p.x, y=p.y;

    const c=blockColors(b.hp,b.mx);
    const grad=ctx.createLinearGradient(x,y,x,y+CELL);
    grad.addColorStop(0,c[0]);
    grad.addColorStop(1,c[1]);

    // danger breathing (game over near)
    let danger=0;
    if(y + CELL >= DANGER_Y){
      danger = 0.35 + 0.25*Math.sin(t*0.006 + b.c*0.9 + b.r*0.6);
    }

    ctx.save();
    ctx.shadowColor=`rgba(15,23,42,${0.20 + danger*0.12})`;
    ctx.shadowBlur=12;
    ctx.shadowOffsetY=7;

    ctx.fillStyle=grad;
    roundRect(x+2,y+2,CELL-4,CELL-4,14);
    ctx.fill();
    ctx.restore();

    // rim
    ctx.save();
    ctx.globalAlpha=0.50 + danger*0.22;
    ctx.strokeStyle= danger>0 ? "rgba(255,255,255,.92)" : "#fff";
    ctx.lineWidth=2;
    roundRect(x+3,y+3,CELL-6,CELL-6,13);
    ctx.stroke();
    ctx.restore();

    // glossy streak
    ctx.save();
    ctx.globalAlpha=0.18 + danger*0.10;
    ctx.fillStyle="#fff";
    roundRect(x+8,y+8,CELL-16,Math.max(10,(CELL-18)*0.35),12);
    ctx.fill();
    ctx.restore();

    // hp text
    ctx.fillStyle="rgba(15,23,42,.88)";
    ctx.font="950 16px system-ui";
    ctx.textAlign="center";
    ctx.textBaseline="middle";
    ctx.fillText(String(b.hp), x+CELL/2, y+CELL/2+0.5);

    // subtle danger glow overlay
    if(danger>0.02){
      ctx.save();
      ctx.globalAlpha=0.10 + danger*0.10;
      ctx.fillStyle="rgba(245,158,11,1)";
      roundRect(x+1.5,y+1.5,CELL-3,CELL-3,14);
      ctx.fill();
      ctx.restore();
    }
  }
}
function drawItems3D(){
  for(const it of G.items){
    if(it.dead) continue;
    const p=itemWorld(it);
    const r=(it.t==="plus")?10:11;

    ctx.save();
    ctx.globalAlpha=0.26;
    ctx.fillStyle = it.t==="plus" ? "rgba(34,197,94,1)" : "rgba(249,115,22,1)";
    ctx.beginPath(); ctx.arc(p.x,p.y,r+7,0,Math.PI*2); ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.shadowColor="rgba(15,23,42,.18)";
    ctx.shadowBlur=10;
    ctx.shadowOffsetY=6;

    const rg=ctx.createRadialGradient(p.x-3,p.y-3,2,p.x,p.y,r);
    if(it.t==="plus"){ rg.addColorStop(0,"#bbf7d0"); rg.addColorStop(1,"#22c55e"); }
    else{ rg.addColorStop(0,"#fed7aa"); rg.addColorStop(1,"#f97316"); }

    ctx.fillStyle=rg;
    ctx.beginPath(); ctx.arc(p.x,p.y,r,0,Math.PI*2); ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.fillStyle="#fff";
    ctx.font="950 14px system-ui";
    ctx.textAlign="center";
    ctx.textBaseline="middle";
    ctx.fillText(it.t==="plus" ? "x" : magicSymbol(it.t), p.x, p.y+0.5);

    ctx.restore();
  }
}
function drawBalls3D(){
  const arr = (G.phase==="gather"||G.phase==="between")
    ? (G.gather.stack && G.gather.stack.length ? G.gather.stack : [])
    : G.ballsArr;

  if(!arr || !arr.length) return;

  for(const b of arr){
    // shadow
    ctx.save();
    ctx.globalAlpha=0.18;
    ctx.fillStyle="rgba(15,23,42,1)";
    ctx.beginPath();
    ctx.ellipse(b.x+2.0,b.y+5.2, b.r*1.2, b.r*0.85, 0, 0, Math.PI*2);
    ctx.fill();
    ctx.restore();

    const g=ctx.createRadialGradient(b.x-2.3,b.y-2.5,1,b.x,b.y,b.r+2);
    g.addColorStop(0,"#ffffff");
    g.addColorStop(0.45,"#e2e8f0");
    g.addColorStop(1,"#94a3b8");

    ctx.save();
    ctx.shadowColor="rgba(15,23,42,.16)";
    ctx.shadowBlur=8;
    ctx.shadowOffsetY=5;
    ctx.fillStyle=g;
    ctx.beginPath(); ctx.arc(b.x,b.y,b.r,0,Math.PI*2); ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.globalAlpha=0.35;
    ctx.fillStyle="#fff";
    ctx.beginPath(); ctx.arc(b.x-b.r*0.35,b.y-b.r*0.40, b.r*0.42, 0, Math.PI*2); ctx.fill();
    ctx.restore();
  }
}


function drawFX(){
  const t=now();
  // prune
  if(G.fx.length){
    G.fx = G.fx.filter(f => (t - f.t0) < (f.dur||300));
  }
  for(const f of G.fx){
    const age=t-f.t0;
    const p=clamp(age/Math.max(1,f.dur||300),0,1);

    if(f.type==="spark"){
      ctx.save();
      ctx.globalAlpha=0.35*(1-p);
      ctx.fillStyle="rgba(56,189,248,1)";
      ctx.beginPath(); ctx.arc(f.x,f.y, 10*(1-p)+2, 0, Math.PI*2); ctx.fill();
      ctx.restore();
      continue;
    }

    if(f.type==="p"){
      // particle
      const dt=1/60;
      // integrate a tiny bit during draw (good enough for feel)
      f.vy += f.g*dt;
      f.x += f.vx*dt;
      f.y += f.vy*dt;
      f.a = Math.max(0, 1-p);

      ctx.save();
      ctx.globalAlpha = 0.85*f.a;
      ctx.fillStyle="rgba(249,115,22,1)";
      ctx.beginPath(); ctx.arc(f.x,f.y,f.r,0,Math.PI*2); ctx.fill();
      ctx.restore();
      continue;
    }

    if(f.type==="magic"){
      const kind=f.kind;
      const alpha = (p<0.15) ? (p/0.15) : (1 - (p-0.15)/0.85);
      const a=clamp(alpha,0,1);

      // main: lasers / cross
      ctx.save();
      ctx.globalAlpha = 0.55*a;
      ctx.lineWidth = 4.0;
      ctx.lineCap="round";
      ctx.shadowColor="rgba(249,115,22,1)";
      ctx.shadowBlur=14;

      const p0=gridXY(f.ic,f.ir);
      const cx=p0.x+CELL/2, cy=p0.y+CELL/2;

      if(kind==="vfire"){
        ctx.strokeStyle="rgba(56,189,248,1)";
        ctx.beginPath(); ctx.moveTo(cx, TOP); ctx.lineTo(cx, BASE_Y); ctx.stroke();
      }else if(kind==="hfire"){
        ctx.strokeStyle="rgba(34,197,94,1)";
        ctx.beginPath(); ctx.moveTo(WALL, cy); ctx.lineTo(LW-WALL, cy); ctx.stroke();
      }else{
        ctx.strokeStyle="rgba(245,158,11,1)";
        ctx.beginPath(); ctx.moveTo(cx, TOP); ctx.lineTo(cx, BASE_Y); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(WALL, cy); ctx.lineTo(LW-WALL, cy); ctx.stroke();

        // shockwave
        ctx.shadowBlur=0;
        ctx.globalAlpha = 0.22*a;
        ctx.strokeStyle="rgba(245,158,11,1)";
        ctx.lineWidth=2.2;
        ctx.beginPath(); ctx.arc(cx,cy, 24 + p*86, 0, Math.PI*2); ctx.stroke();
      }
      ctx.restore();

      // highlight affected cells (soft)
      if(Array.isArray(f.cells) && f.cells.length){
        ctx.save();
        ctx.globalAlpha=0.12*a;
        ctx.fillStyle="rgba(249,115,22,1)";
        for(const c of f.cells){
          const q=gridXY(c.c,c.r);
          roundRect(q.x+2,q.y+2,CELL-4,CELL-4,14);
          ctx.fill();
        }
        ctx.restore();
      }
    }
  }
}

function drawAimLine(){
  if(!G.started) return;
  if(G.phase!=="standby") return;

  const ax=G.baseX, ay=BASE_Y;

  if(!G.aim.active || !G.aim.sol){
    ctx.save();
    ctx.globalAlpha=0.10;
    ctx.strokeStyle="rgba(56,189,248,.9)";
    ctx.lineWidth=2;
    ctx.beginPath();
    ctx.moveTo(ax,ay);
    ctx.lineTo(ax, ay-210);
    ctx.stroke();
    ctx.restore();
    return;
  }

  const s=G.aim.sol;
  const elev=s.elev;

  let col="rgba(239,68,68,.95)";
  if(s.ok){
    if(elev < s.pol.warnDeg) col="rgba(245,158,11,.95)";
    else col="rgba(34,197,94,.95)";
  }

  const len=clamp(220 + (elev*4.2), 220, 420);
  const ex=ax + s.dx*len;
  const ey=ay + s.dy*len;

  // dotted reflect preview
  const path = calcReflectPathWithBlocks(ax, ay, s.dx, s.dy, len);


  ctx.save();
  ctx.setLineDash([6,6]);
  ctx.strokeStyle="rgba(15,23,42,.45)";
  ctx.lineWidth=1.6;
  ctx.beginPath();
  ctx.moveTo(path[0].x, path[0].y);
  for(let i=1;i<path.length;i++) ctx.lineTo(path[i].x, path[i].y);
  ctx.stroke();
  ctx.restore();

  // main line
  ctx.save();
  ctx.strokeStyle=col;
  ctx.lineWidth=3.0;
  ctx.lineCap="round";
  ctx.shadowColor="rgba(15,23,42,.25)";
  ctx.shadowBlur=10;
  ctx.shadowOffsetY=4;
  ctx.beginPath(); ctx.moveTo(ax,ay); ctx.lineTo(ex,ey); ctx.stroke();
  ctx.restore();

  // glow overlay
  ctx.save();
  ctx.globalAlpha=0.22;
  ctx.strokeStyle=col;
  ctx.lineWidth=10;
  ctx.lineCap="round";
  ctx.beginPath(); ctx.moveTo(ax,ay); ctx.lineTo(ex,ey); ctx.stroke();
  ctx.restore();

  // end dot
  ctx.save();
  ctx.fillStyle=col;
  ctx.shadowColor=col;
  ctx.shadowBlur=12;
  ctx.beginPath(); ctx.arc(ex,ey,4.2,0,Math.PI*2); ctx.fill();
  ctx.restore();

// angle label (UI badge style, numeric kept)
const label = elev.toFixed(1) + "\u00B0";
const lx = clamp(ex+10, 12, LW-72);
const ly = clamp(ey, TOP+16, BASE_Y-16);

ctx.save();

// background pill
ctx.globalAlpha = 0.92;
ctx.fillStyle = "rgba(255,255,255,0.88)";
roundRect(lx-6, ly-10, ctx.measureText ? 42 : 42, 20, 10);
ctx.fill();

// text
ctx.fillStyle = "rgba(15,23,42,.85)";
ctx.font = "800 12px system-ui";
ctx.textAlign = "left";
ctx.textBaseline = "middle";
ctx.fillText(label, lx, ly);

ctx.restore();

}

function draw(){
  // ① 프레임 시작: 캔버스 픽셀 기준 초기화
  ctx.setTransform(1,0,0,1,0,0);
  ctx.clearRect(0,0,cvs.width,cvs.height);

  // ② WORLD 좌표계 진입
  beginWorld();

  // ③ 이후는 전부 WORLD 기준
  drawBG();
  drawSoftGrid();
  drawStandbyCenterLine();
  drawBlocks3D();
  drawItems3D();
  drawBalls3D();
  drawFX();
  drawAimLine();
  
}


/* =========================================================
   GAME LOOP
   ========================================================= */
let lastT=now();

function tick(){
  const t=now();
  let dt=(t-lastT)/1000;
  lastT=t;

  if(dt>0.06) dt=CFG.dtCap;
  dt=Math.min(dt, CFG.dtCap);

  tickZoom(dt);

  if(G.phase==="shot"){
    
for(const ball of G.ballsArr){
  // hitSet: 같은 프레임 내 동일 블록 중복 히트 방지용
  if(ball.hitSet) ball.hitSet.clear();
}


    let aliveCount=0;

    for(const ball of G.ballsArr){
      if(!ball.alive) continue;
      if(ball.delay>0){ ball.delay-=dt; aliveCount++; continue; }

      // integrate with substeps for stable sweep
      let remain=dt;
      while(remain>0){
        const step=Math.min(remain, CFG.subStep);
        remain-=step;

        // move & collide multiple times within this step
        let subRemain=1;
        let colCount=0;

        while(subRemain>0.00001 && colCount<CFG.maxCollPerStep){
          const res=sweepBall(ball, step*subRemain);
          subRemain = res.remain;

          if(res.hit){
            if(res.hit.type==="wall"){
              reflect(ball, res.hit.nx, res.hit.ny);
}else if(res.hit.type==="block"){
  const b = res.hit.b;

  // 🔥 충돌이 발생했으면 HP 감소는 우선 보장
  if(b && b.hp > 0){
    if(!ball.hitSet.has(b)){
      ball.hitSet.add(b);   // 이 공은 이 블록 1회만

 // 🔒 one-hit 브릭 안정화
if(b.oneHit){
  b.hp = 0;        // 즉시 제거
  b.__hit = true; // 재충돌 방지 락
} else {
  b.hp--;
}

if(b.hp < 0) b.hp = 0;

// ✅ HIT 카운트는 "충돌 1회" 기준
G.hit++;
updateHitHUD();     // 숫자 즉시
updateHitColor();   // ✅ 색상도 즉시



SFX.hit(); vib(6);

// ✅ SCORE는 "브릭 파괴" 기준
if(b.hp === 0){
  G.score++;
  SFX.brk();
}
     
      
      
    }
  }

  // 반사는 항상 수행
  reflect(ball, res.hit.nx, res.hit.ny);
}


          colCount++; // safety: runaway collision guard

          }else{
            // no collision for rest
            subRemain=0;
          }
        }

        // items after move
        hitItem(ball);

        // below baseline end
        if(ball.y > BASE_Y+26){
          ball.alive=false;
          break;
        }
      }

      if(ball.alive) aliveCount++;
    }

    cleanupAfterShot();
    applyMagicQueueOnce();

    if(aliveCount===0){
      updateBestsIfNeeded(G.score,G.stage);
      saveState();
      initAdsLazy();
      startGather();
    }
  }
  else if(G.phase==="gather"){
    const arr=G.gather.stack||[];
    let done=0;

    for(let i=0;i<arr.length;i++){
      const b=arr[i];
      const mult = 1 + i*0.06;
      b.t = clamp(b.t + dt*CFG.gatherSpeed/mult, 0, 1);

      const tt=b.t*b.t*(3-2*b.t);
      b.x = b.x + (b.tx - b.x) * (tt*0.22 + 0.08);
      b.y = b.y + (b.ty - b.y) * (tt*0.24 + 0.10);

      if(Math.abs(b.x-b.tx)<CFG.gatherSnap && Math.abs(b.y-b.ty)<CFG.gatherSnap){
        b.x=b.tx; b.y=b.ty; done++;
      }
    }

    if(done===arr.length){
      G.phase="between";
      G.gather.done=true;
      btnNext.disabled=false;
      btnNext.focus?.();
      syncUI();
      toast("Ready ㅣ Next Turn", 980);

      SFX.next();
      vib(14);

      // clean
      G.ballsArr=[];
      saveState();
    }
  }

  draw();
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);

/* =========================================================
   RESTORE ON LOAD
   ========================================================= */
(function boot(){
  // set diff btn
  document.querySelectorAll(".rb32-dbtn").forEach(b=>{
    b.classList.toggle("active", b.getAttribute("data-d")===G.diff);
  });
  elMode.textContent="Mode: "+preset(G.diff).label;

  const ok=loadState();
  ensureToday();
  if(ok) toast("Restored", 900);
  else syncPills(0);

  syncUI();
  saveState();
})();

/* global runtime safety */
window.addEventListener("error", ()=>{
  try{
    G.phase="idle";
    G.started=false;
    G.aim.active=false;
    G.ballsArr=[];
    syncUI();
  }catch(e){}
});

})();
