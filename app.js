(() => {
'use strict';
const E=BrickEngine,$=id=>document.getElementById(id),canvas=$('game'),ctx=canvas.getContext('2d',{alpha:false});
const storage={get(k,f){try{return JSON.parse(localStorage.getItem(k))??f}catch{return f}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}}};
const CFG='bv_brickblast_v2_prefs',SAVE='bv_brickblast_v2_save',REC='bv_brickblast_v2_records',RUNS='bv_brickblast_v21_runs';
const POST='https://www.bitevoyage.com/2026/12/online-brick-breaker-multiball-game-freeonline-brick-breaker-multiball-game-free.html';
let pref={mode:'blast',diff:'easy',sound:true,haptic:false,lowfx:matchMedia('(prefers-reduced-motion: reduce)').matches,...storage.get(CFG,{})};
if(!E.MODES[pref.mode])pref.mode='classic';if(!E.DIFF[pref.diff])pref.diff='easy';
let records=storage.get(REC,{});if(!records||typeof records!=='object'||Array.isArray(records))records={};
let saved=storage.get(SAVE,null),s=E.valid(saved)?saved:E.make(pref.mode,pref.diff);let runs=storage.get(RUNS,{});if(!runs||typeof runs!=='object'||Array.isArray(runs))runs={};const queryMode=new URLSearchParams(location.search).get('mode');if(parent!==window)document.body.classList.add('embed');
let paused=s.phase==='play',keys=new Set(),time=performance.now(),acc=0,lastSave=0,lastHUD='',lastNotice='',lastFX=0,ac=null,pendingConfirm=null,wasPaused=false,parentH=0,parentAvail=0,parentPortrait=null,lastLayoutW=0,lastLayoutH=0,lastLayoutAvail=0,lastFit=false,lastPortrait=null,lastFullscreen=false;
let modeHelp={classic:'기본 반사판 액션 · 클래식 벽돌 배치',blast:'공 3개로 시작 · 멀티볼과 파워업 강화',maze:'벽돌 통로와 강화 블록을 노리는 전략 모드',endless:'끝없이 이어지는 스테이지 · 개인 최고 기록',zen:'목숨 제한 없이 벽돌을 깨는 편안한 모드'};
const powerNames={split:'멀티볼',plus:'추가볼',bomb:'폭탄',wide:'확장',pierce:'관통',shield:'보호막',laser:'레이저',slow:'감속',magnet:'자석'};
const glyph={split:'×3',plus:'+5',bomb:'✹',wide:'↔',pierce:'↟',shield:'◇',laser:'⚡',slow:'❄',magnet:'◎'};
const palettes=[['#79f2de','#28bdae','#126674'],['#b7a2ff','#865cd5','#47318f'],['#ffe3a3','#d8a64b','#8f5c19'],['#b5eeff','#59acd9','#23577f'],['#ffb09c','#e56869','#8d3d51'],['#b7ed98','#69b95c','#367d61']];
function key(st=s){return st.mode+'|'+st.diff+(st.daily?'|daily|'+st.daily:'');}
function rec(st=s){let k=key(st);return records[k]&&typeof records[k]==='object'?records[k]:{best:0,clears:0,runs:0,over:0,maxCombo:0,unlocked:1,stars:{}};}
function publish(st=s){const r=rec(st);r.best=Math.max(Number(r.best)||0,st.score);r.maxCombo=Math.max(Number(r.maxCombo)||0,st.maxCombo);if(!st.reported&&(st.phase==='clear'||st.phase==='over')){r.runs=(r.runs||0)+1;if(st.phase==='clear'){r.clears=(r.clears||0)+1;r.unlocked=Math.min(100,Math.max(r.unlocked||1,st.stage+1));r.stars=r.stars||{};r.stars[st.stage]=Math.max(r.stars[st.stage]||0,st.lost===0?3:st.lost===1?2:1);}else r.over=(r.over||0)+1;st.reported=true;}records[key(st)]=r;storage.set(REC,records);}
function snapshot(st=s){return JSON.parse(JSON.stringify({...st,fx:[]}));}
function persistRuns(){const dates=Object.keys(runs).filter(k=>k.includes('|daily|')).sort((a,b)=>b.localeCompare(a));for(const k of dates.slice(14))delete runs[k];return storage.set(RUNS,runs);}
if(E.valid(saved)&&!E.valid(runs[key(saved)])){runs[key(saved)]=snapshot(saved);persistRuns();}
function save(){publish();runs[key(s)]=snapshot();const ok=persistRuns();storage.set(SAVE,snapshot());storage.set(CFG,pref);if(!ok)$('status').textContent='저장 공간이 부족하여 진행 저장에 실패했습니다.';}
function requestScroll(reason='navigate'){if(parent!==window)parent.postMessage({type:'bv-brick-scroll',version:2,revision:'2.2.0',reason},'*');}
function settings(open){$('settings').hidden=!open;$('menu').setAttribute('aria-expanded',String(open));}
function levels(){const r=rec();let max=Math.min(100,Math.max(1,Number(r.unlocked)||1,s.stage));$('level').replaceChildren();let list=s.daily||s.mode==='endless'?[s.stage]:Array.from({length:max},(_,i)=>i+1);for(let i of list){let o=document.createElement('option');o.value=i;o.textContent=i+'단계'+(r.stars?.[i]?' · '+'★'.repeat(r.stars[i]):'');$('level').append(o);}$('level').value=String(s.stage);$('level').disabled=!!s.daily||s.mode==='endless';}
function selectUI(){document.querySelectorAll('#modes button').forEach(b=>{const active=b.dataset.mode===s.mode&&!s.daily;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});$('diff').value=s.diff;$('modeHelp').textContent=s.daily?'오늘의 도전 · '+s.daily:modeHelp[s.mode];$('daily').setAttribute('aria-pressed',String(!!s.daily));levels();}
function sync(){acc=0;keys.clear();lastHUD='';lastFX=s.broken;selectUI();renderOverlay();paintHUD();}
function useState(next){s=next;paused=s.phase==='play';pref.mode=s.mode;pref.diff=s.diff;save();sync();}
function switchRun(mode,d=s.diff,daily='',lv=1,shouldScroll=true){
 if(!E.MODES[mode]||!E.DIFF[d])return;
 const wanted={mode,diff:d,daily};if(key(wanted)===key(s)){if(shouldScroll)requestScroll();return;}
 save();const old=runs[key(wanted)];useState(E.valid(old)?snapshot(old):E.make(mode,d,lv,daily));settings(false);if(shouldScroll)requestScroll();
}
for(const [m,n] of Object.entries(E.MODES)){let b=document.createElement('button');b.type='button';b.dataset.mode=m;b.textContent=n;b.onclick=()=>switchRun(m,s.diff,'',1);$('modes').append(b);}
function fresh(mode=s.mode,d=s.diff,lv=s.stage,daily=s.daily){useState(E.make(mode,d,lv,daily));}
function beginPlaying(scroll=true){paused=false;settings(false);E.launch(s);lastHUD='';renderOverlay();paintHUD();save();if(scroll)requestScroll('start');canvas.focus({preventScroll:true});}
function askRestart(action,text){
 if(pendingConfirm)return;wasPaused=paused;pause(true);pendingConfirm=action;$('confirmText').textContent=text||'현재 선택한 게임을 새로 시작합니다. 개인 최고 기록은 유지됩니다.';const q=$('confirmDialog');if(typeof q.showModal==='function')q.showModal();else q.setAttribute('open','');
}
function finishConfirm(yes){if(!pendingConfirm)return;let action=pendingConfirm;pendingConfirm=null;const q=$('confirmDialog');if(q.open&&typeof q.close==='function')q.close();else q.removeAttribute('open');if(yes){audio();action();}else{paused=wasPaused;lastHUD='';sync();save();if(!paused&&s.phase==='play')canvas.focus({preventScroll:true});}}
function startSettings(){const action=()=>{fresh();beginPlaying(true);};if(s.started&&!['clear','over'].includes(s.phase))askRestart(action);else action();}
function start(){
 if(pendingConfirm||$('recordDialog').open||$('shareDialog').open)return;
 if(paused){paused=false;settings(false);lastHUD='';renderOverlay();paintHUD();save();requestScroll('start');canvas.focus({preventScroll:true});return;}
 if(s.phase==='clear'){const done=(s.stage>=100&&s.mode!=='endless')||s.daily;const score=s.score,m=s.mode,d=s.diff;if(done){fresh(m,d,1,'');return;}fresh(m,d,s.stage+1,s.daily);if(m==='endless')s.score=score;beginPlaying(true);return;}
 if(s.phase==='over'){fresh();beginPlaying(true);return;}
 if(s.phase==='play'){E.launch(s);paintHUD();return;}beginPlaying(true);
}
function pause(force){if(s.phase!=='play')return;const next=typeof force==='boolean'?force:!paused;if(next===paused)return;paused=next;keys.clear();save();lastHUD='';renderOverlay();paintHUD();}
function renderOverlay(){let phase=paused?'pause':s.phase,o=$('overlay');o.hidden=phase==='play';$('secondary').hidden=true;switch(phase){case'ready':$('ovTitle').textContent=s.started?'다시 발사!':E.MODES[s.mode]+' · '+E.DIFF[s.diff].label;$('ovText').textContent=s.started?'패들을 움직인 뒤 공 발사 버튼을 누르세요.':'좌우로 패들을 움직여 벽돌을 깨세요.\n아이템을 받으면 공이 늘어납니다.';$('primary').textContent=s.started?'공 발사':'게임 시작';break;case'pause':$('ovTitle').textContent='일시정지';$('ovText').textContent=E.MODES[s.mode]+' · '+E.DIFF[s.diff].label+'\n준비되면 이어서 도전하세요.';$('primary').textContent='이어하기';break;case'clear':$('ovTitle').textContent=s.daily?'오늘의 도전 성공!':s.stage===100&&s.mode!=='endless'?'100단계 완주!':'STAGE CLEAR!';$('ovText').textContent='★'.repeat(s.lost===0?3:s.lost===1?2:1)+'\n점수 '+s.score.toLocaleString()+' · 최대 콤보 '+s.maxCombo;$('primary').textContent=s.daily||s.stage===100&&s.mode!=='endless'?'처음부터':'다음 스테이지';break;case'over':$('ovTitle').textContent='좋은 도전이었어요';$('ovText').textContent='점수 '+s.score.toLocaleString()+' · 최대 콤보 '+s.maxCombo;$('primary').textContent='다시 도전';break;}}
function paintHUD(){let h=[s.phase,paused,s.stage,s.mode,s.diff,s.score,s.lives,s.broken,s.combo,s.balls.length,Math.round(s.effects.wide),Math.round(s.effects.pierce),Math.round(s.effects.slow),Math.round(s.effects.magnet),Math.round(s.effects.laser),s.effects.shield,s.balls.some(b=>b.stuck),s.notice,s.noticeTime>0].join('|');if(h===lastHUD)return;lastHUD=h;
 $('modeLabel').textContent=(s.daily?'오늘 · ':'')+E.MODES[s.mode]+' · '+E.DIFF[s.diff].label;$('stage').textContent=String(s.stage).padStart(2,'0');$('score').textContent=s.score.toLocaleString();$('best').textContent=Math.max(rec().best||0,s.score).toLocaleString();$('life').textContent=s.mode==='zen'?'∞':'♥ '+s.lives;let p=Math.round(s.broken/Math.max(1,s.total)*100);$('bar').style.width=p+'%';$('progressText').textContent=p+'%';$('ballCount').textContent='● 공 '+(s.phase==='ready'?(s.mode==='blast'?3:1):s.balls.length);$('combo').textContent='COMBO '+s.combo;let active=Object.entries(s.effects).filter(([k,v])=>v>0).map(([k,v])=>powerNames[k]+(k==='shield'?' '+v:' '+Math.ceil(v)+'s'));$('activePower').textContent=active.join(' · ')||'아이템 대기';$('toast').textContent=s.noticeTime>0&&s.phase==='play'?s.notice:'';$('launch').textContent=paused?'이어하기':s.phase==='clear'?'다음':s.phase==='over'?'재도전':s.phase==='play'?(s.balls.some(b=>b.stuck)?'공 풀기':'플레이 중'):s.started?'공 발사':'게임 시작';$('pause').setAttribute('aria-pressed',String(paused));const canRelease=s.phase==='play'&&!paused&&s.balls.some(b=>b.stuck);$('launch').hidden=!canRelease;$('launch').disabled=!canRelease;$('actions').setAttribute('data-release',String(canRelease));}
function audio(){if(!pref.sound)return;try{ac=ac||new (window.AudioContext||window.webkitAudioContext)();if(ac.state==='suspended')ac.resume().catch(()=>{});}catch{}}
function beep(freq=500){if(!pref.sound||!ac||ac.state!=='running')return;try{let o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime;o.type='sine';o.frequency.setValueAtTime(freq,t);o.frequency.exponentialRampToValueAtTime(freq*1.35,t+.06);g.gain.setValueAtTime(.035,t);g.gain.exponentialRampToValueAtTime(.001,t+.085);o.connect(g);g.connect(ac.destination);o.start(t);o.stop(t+.095);}catch{}}
function toggles(){$('sound').setAttribute('aria-pressed',String(pref.sound));$('sound').textContent=pref.sound?'♪':'♬̸';$('haptic').checked=pref.haptic;$('lowfx').checked=pref.lowfx;}
$('sound').onclick=()=>{pref.sound=!pref.sound;toggles();audio();save();};$('haptic').onchange=e=>{pref.haptic=e.target.checked;save();};$('lowfx').onchange=e=>{pref.lowfx=e.target.checked;save();};
$('diff').onchange=()=>{const next=$('diff').value;if(!E.DIFF[next])return;switchRun(s.mode,next,'',1,false);};
$('level').onchange=()=>{const lv=Number($('level').value);if(lv===s.stage||s.daily||s.mode==='endless'||!Number.isInteger(lv)||lv<1||lv>(rec().unlocked||1)){levels();return;}const action=()=>{fresh(s.mode,s.diff,lv,'');beginPlaying(true);};if(s.started&&!['clear','over'].includes(s.phase))askRestart(action,'선택한 단계로 이동하면 현재 단계 진행은 대체됩니다. 기록은 유지됩니다.');else action();};
$('menu').onclick=()=>{if(!$('settings').hidden)settings(false);else{pause(true);settings(true);}};
$('closeSettings').onclick=()=>settings(false);
$('primary').onclick=()=>{audio();start();};$('launch').onclick=()=>{audio();start();};$('secondary').onclick=startSettings;$('restart').onclick=startSettings;$('pause').onclick=()=>pause();
$('confirmNo').onclick=()=>finishConfirm(false);$('confirmYes').onclick=()=>finishConfirm(true);$('confirmDialog').addEventListener('cancel',e=>{e.preventDefault();finishConfirm(false);});
$('daily').onclick=()=>{let date=E.day();switchRun('classic','normal',date,1+E.hash(date)%100);};
$('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else if($('app').requestFullscreen)await $('app').requestFullscreen();else if(parent!==window)window.open(location.href.split('?')[0],'_blank','noopener');}catch{window.open(location.href.split('?')[0],'_blank','noopener');}};
function shareFallback(){const q=$('shareDialog');$('shareInput').value=POST+'#brick-play';if(!q.open){pause(true);q.showModal();}}
$('share').onclick=async()=>{const url=POST+'#brick-play';if(navigator.share){try{await navigator.share({title:'BRICK BLAST Infinity',text:'내 점수 '+s.score.toLocaleString(),url});return;}catch(e){if(e?.name==='AbortError')return;}}try{if(!navigator.clipboard?.writeText)throw Error('clipboard');await navigator.clipboard.writeText(url);$('status').textContent='링크 복사 완료';$('share').textContent='복사 완료';setTimeout(()=>{$('share').textContent='공유';},1300);}catch{shareFallback();}};
$('shareCopy').onclick=async()=>{try{await navigator.clipboard.writeText($('shareInput').value);$('shareCopy').textContent='복사 완료';}catch{$('shareInput').focus();$('shareInput').select();$('shareCopy').textContent='링크 선택 완료';}};
$('closeShare').onclick=()=>{$('shareDialog').close();$('shareCopy').textContent='링크 복사';};
$('records').onclick=()=>{pause(true);let el=$('recordList');el.replaceChildren();for(const [m,name] of Object.entries(E.MODES))for(const [d,info] of Object.entries(E.DIFF)){let r=rec({mode:m,diff:d,daily:''});let row=document.createElement('div');row.className='rec';let a=document.createElement('span'),b=document.createElement('strong');a.textContent=name+' · '+info.label;b.textContent='최고 '+(r.best||0).toLocaleString();let c=document.createElement('span'),v=document.createElement('span');c.textContent='완료 '+(r.clears||0)+' / '+(r.runs||0)+'회 · '+(r.runs?Math.round(100*(r.clears||0)/r.runs):0)+'%';v.textContent='콤보 '+(r.maxCombo||0);row.append(a,b,c,v);el.append(row);}let daily=rec({mode:'classic',diff:'normal',daily:E.day()});let p=document.createElement('p');p.textContent='오늘의 도전 최고 기록: '+(daily.best||0).toLocaleString();el.append(p);$('recordDialog').showModal();};$('closeRecord').onclick=()=>$('recordDialog').close();
function move(e){if(paused||s.phase==='clear'||s.phase==='over')return;let r=canvas.getBoundingClientRect();if(r.width>0)s.target=E.clamp((e.clientX-r.left)/r.width*E.W,0,E.W);}
canvas.addEventListener('pointerdown',e=>{if(e.pointerType!=='mouse')canvas.setPointerCapture(e.pointerId);move(e);audio();canvas.focus({preventScroll:true});});canvas.addEventListener('pointermove',e=>{if(e.pointerType==='mouse'||canvas.hasPointerCapture(e.pointerId))move(e);});
window.addEventListener('keydown',e=>{if($('recordDialog').open||$('shareDialog').open||pendingConfirm)return;if(/INPUT|SELECT|BUTTON/.test(document.activeElement?.tagName)&&e.key!=='Escape')return;const k=e.key.toLowerCase();if(['arrowleft','arrowright','a','d',' ','p','escape'].includes(k)){e.preventDefault();keys.add(k);if(!e.repeat&&k===' '){audio();start();}if(!e.repeat&&(k==='p'||k==='escape'))pause();}});window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));window.addEventListener('blur',()=>{keys.clear();});document.addEventListener('visibilitychange',()=>{if(document.hidden){pause(true);save();}});window.addEventListener('pagehide',save);
// Fit to parent viewport, never infer device direction from the iframe height.
function physicalPortrait(){
 const type=window.screen?.orientation?.type;
 if(typeof type==='string'&&/^(portrait|landscape)/.test(type))return type.startsWith('portrait');
 const sw=window.screen?.width,sh=window.screen?.height;
 if(sw>0&&sh>0&&sw!==sh)return sw<sh;
 return (window.visualViewport?.width||window.innerWidth||480)<(window.visualViewport?.height||window.innerHeight||800);
}
function layout(force=false){
 const app=$('app'),w=app.clientWidth||window.innerWidth||480;
 const fullscreen=!!document.fullscreenElement,standalone=fullscreen||parent===window;
 const h=E.clamp(Math.round(standalone?(window.visualViewport?.height||window.innerHeight||800):(parentH||800)),180,1800);
 const available=E.clamp(Math.round(standalone?h:(parentAvail||h-135)),100,h);
 // Until the parent responds, choose a safe stacked layout.
 const portrait=standalone?physicalPortrait():(parentPortrait??true);
 const fit=w>=440||fullscreen;
 const dw=Math.abs(w-lastLayoutW),dh=h-lastLayoutH,da=available-lastLayoutAvail;
 const playing=s.phase==='play'&&!paused;
 // Keep sizing stable during a rally. Always accept orientation, width, fullscreen and real height reductions.
 const threshold=playing&&dh>=0&&da>=0?80:6;
 if(!force&&fit===lastFit&&portrait===lastPortrait&&fullscreen===lastFullscreen&&dw<2&&Math.abs(dh)<threshold&&Math.abs(da)<threshold)return;
 lastLayoutW=w;lastLayoutH=h;lastLayoutAvail=available;lastFit=fit;lastPortrait=portrait;lastFullscreen=fullscreen;
 const doc=document.documentElement,style=doc.style;
 const short=!portrait&&w>=540&&h<540;
 const wide=!portrait&&!short&&w>=740;
 const side=short||wide;
 document.body.classList.toggle('fit-landscape',short);
 document.body.classList.toggle('fit-wide',wide);
 document.body.classList.toggle('fit-portrait',!side);
 document.body.classList.toggle('fit-viewport',fit);
 style.setProperty('--bb-vh',h+'px');
 if(!fit){document.body.classList.toggle('fit-compact',false);document.body.classList.toggle('fit-tiny',false);return;}
 // The compact HUD is always above the board in stacked mode. Its measured offset
 // does not depend on the previously calculated board size or stage state.
 let inset=20;try{const css=window.getComputedStyle(app);inset=(parseFloat(css.paddingLeft)||0)+(parseFloat(css.paddingRight)||0)}catch{}
 const inner=Math.max(100,w-inset);
 let top=Math.max(0,$('board').getBoundingClientRect().top-app.getBoundingClientRect().top);
 const remaining=Math.max(0,available-top-10);
 // Reserve the action strip only when there is enough height; otherwise prioritize
 // the paddle. Share/restart can remain immediately below the visible viewport.
 const reserve=!side&&remaining>=470?56:0;
 const sideMin=155,sideMax=248,gap=10;
 const widthLimit=side?inner-sideMin-gap:inner;
 // Keep the original 480:620 logical coordinates. No resize of game state.
 const target=Math.max(80,Math.floor(Math.min(side?680:620,widthLimit,(remaining-reserve)*480/620)));
 const sideWidth=side?Math.max(64,Math.min(sideMax,Math.max(Math.min(sideMin,Math.floor(target*.82)),Math.round(target*.43)),inner-target-gap)):0;
 style.setProperty('--bb-fitboard-w',target+'px');
 style.setProperty('--bb-side-w',sideWidth+'px');
 style.setProperty('--bb-stack-w',Math.min(inner,Math.max(target,340))+'px');
 document.body.classList.toggle('fit-compact',short||target<300);
 document.body.classList.toggle('fit-tiny',side&&sideWidth<155);
}
window.addEventListener('message',e=>{if(e.source!==parent||!['https://www.bitevoyage.com','https://bitevoyage.com',location.origin].includes(e.origin))return;let d=e.data;if(d?.type==='bv-brick-pause')pause(true);if(d?.type==='bv-brick-select'&&E.MODES[d.mode])switchRun(d.mode,s.diff,'',1,false);if(d?.type==='bv-brick-viewport'&&Number.isFinite(d.height)){parentH=d.height;parentAvail=Number.isFinite(d.availableHeight)&&d.availableHeight>0?d.availableHeight:0;parentPortrait=typeof d.portrait==='boolean'?d.portrait:(Number.isFinite(d.outerWidth)?d.outerWidth<=d.height:parentPortrait);layout();}});
window.addEventListener('resize',()=>layout());window.visualViewport?.addEventListener('resize',()=>layout());window.screen?.orientation?.addEventListener?.('change',()=>layout(true));document.addEventListener('fullscreenchange',()=>layout(true));
function resize(){let r=canvas.getBoundingClientRect(),d=Math.min(pref.lowfx?1.5:2.5,devicePixelRatio||1);let w=Math.max(1,Math.round(r.width*d)),h=Math.max(1,Math.round(r.height*d));if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}draw();}
new ResizeObserver(resize).observe(canvas);let ph=0;new ResizeObserver(()=>{layout();if(parent===window||document.fullscreenElement)return;let h=Math.ceil(document.getElementById('app').getBoundingClientRect().height);if(Math.abs(h-ph)>1){ph=h;parent.postMessage({type:'bv-brick-height',height:h,version:2,revision:'2.2.0'},'*');}}).observe($('app'));
let brickSprites=new Map();const themes=[['#132e42','#0b192a','#07121c'],['#252044','#15182f','#080c21'],['#423331','#201f22','#101216'],['#123c50','#112537','#081820'],['#422131','#261c24','#110f18'],['#12423a','#162d3c','#0a1327']];function theme(){return Math.floor(((s.stage-1)%100)/17);}
function rr(c,x,y,w,h,r){c.beginPath();c.roundRect(x,y,w,h,r);}
function sprite(b){let k=theme()+'|'+b.color+'|'+b.kind+'|'+b.hp;let im=brickSprites.get(k);if(im)return im;im=document.createElement('canvas');im.width=90;im.height=60;let c=im.getContext('2d');c.scale(2.75,2.75);let [hi,mid,lo]=palettes[(b.color+theme())%6];if(b.kind==='boss')[hi,mid,lo]=['#fff0b4','#bb7b48','#754b6d'];let g=c.createLinearGradient(0,0,0,20);g.addColorStop(0,hi);g.addColorStop(.23,mid);g.addColorStop(1,lo);c.fillStyle='#0005';rr(c,1,2,30,18,2.8);c.fill();c.fillStyle=g;rr(c,0,0,30,18,2.8);c.fill();c.strokeStyle='#ffffff65';c.lineWidth=.7;rr(c,.7,.7,28.6,16.6,2.5);c.stroke();c.fillStyle='#ffffff85';c.fillRect(3,2,24,1.3);c.fillStyle='#ffffff24';c.fillRect(4,4,22,2);c.fillStyle='#00000026';c.fillRect(3,15,24,2);if(b.kind==='burst'||b.hp>1){c.fillStyle='#0b1627b8';c.font='bold 10px system-ui';c.textAlign='center';c.fillText(b.kind==='burst'?'✦':b.hp,15,12.5);}brickSprites.set(k,im);return im;}
function draw(){let {W,H,PY,R}=E;ctx.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);let g=ctx.createLinearGradient(0,0,W,H);const bg=themes[theme()];g.addColorStop(0,bg[0]);g.addColorStop(.64,bg[1]);g.addColorStop(1,bg[2]);ctx.fillStyle=g;ctx.fillRect(0,0,W,H);ctx.strokeStyle='#82a9c209';ctx.lineWidth=1;for(let x=0;x<W;x+=24){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,H);ctx.stroke();}for(let y=0;y<H;y+=24){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke();}
 for(const b of s.blocks)if(b.hp>0)ctx.drawImage(sprite(b),b.x,b.y,32.7,21.8);
 if(s.effects.shield>0){ctx.strokeStyle='#71dfc9';ctx.lineWidth=2;ctx.setLineDash([8,5]);ctx.beginPath();ctx.moveTo(5,H-5);ctx.lineTo(W-5,H-5);ctx.stroke();ctx.setLineDash([]);}
 ctx.strokeStyle='#abc9dd24';ctx.beginPath();ctx.moveTo(7,PY+23);ctx.lineTo(W-7,PY+23);ctx.stroke();let w=E.width(s),x=s.paddle-w/2;let pg=ctx.createLinearGradient(0,PY,0,PY+E.PH);pg.addColorStop(0,'#fff6ce');pg.addColorStop(.36,'#e5bf69');pg.addColorStop(1,'#8f672d');if(!pref.lowfx){ctx.shadowColor='#f1d681';ctx.shadowBlur=12;}ctx.fillStyle=pg;rr(ctx,x,PY,w,E.PH,6);ctx.fill();ctx.shadowBlur=0;ctx.fillStyle='#fff3c2';rr(ctx,x+7,PY+1,w-14,2,1);ctx.fill();let display=s.phase==='ready'?[{x:s.paddle,y:PY-R-1,vx:0,vy:0}]:s.balls;
 for(const b of display){if(!pref.lowfx&&display.length<32){ctx.strokeStyle='#69c9ec50';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(b.x-b.vx*.045,b.y-b.vy*.045);ctx.lineTo(b.x,b.y);ctx.stroke();ctx.shadowColor='#7be7ff';ctx.shadowBlur=13;}const ballg=ctx.createRadialGradient(b.x-R*.35,b.y-R*.35,.4,b.x,b.y,R);ballg.addColorStop(0,'#ffffff');ballg.addColorStop(.60,s.effects.pierce>0?'#ffe5a5':'#d7faff');ballg.addColorStop(1,s.effects.pierce>0?'#ff9b3b':'#74cde9');ctx.fillStyle=ballg;ctx.beginPath();ctx.arc(b.x,b.y,R,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;}
 for(const i of s.items){ctx.fillStyle=i.k==='split'||i.k==='plus'?'#168f9e':'#a06e36';ctx.strokeStyle='#d4f6cc';ctx.lineWidth=1.1;ctx.beginPath();ctx.arc(i.x,i.y,11,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.fillStyle='#fff';ctx.font='bold 11px system-ui';ctx.textAlign='center';ctx.fillText(glyph[i.k],i.x,i.y+4);}
 if(!pref.lowfx)for(const f of s.fx){const a=1-f.t/.48;ctx.globalAlpha=Math.max(0,1-a);ctx.strokeStyle=f.k==='burst'?'#ffd077':'#8ceee7';ctx.lineWidth=1.6;ctx.beginPath();ctx.arc(f.x,f.y,3+a*(f.k==='burst'?48:16),0,Math.PI*2);ctx.stroke();if(f.k==='break'||f.k==='burst'){ctx.fillStyle='#ffdd9a';for(let j=0;j<5;j++){let angle=j*1.26;ctx.fillRect(f.x+Math.cos(angle)*a*24,f.y+Math.sin(angle)*a*24,2.4,2.4);}}if(f.k==='laser'){ctx.beginPath();ctx.moveTo(s.paddle,PY);ctx.lineTo(f.x,f.y);ctx.stroke();}ctx.globalAlpha=1;}
 if(s.phase==='ready'&&s.diff==='easy'){ctx.setLineDash([4,6]);ctx.strokeStyle='#8ddcd188';ctx.beginPath();ctx.moveTo(s.paddle,PY-10);ctx.lineTo(E.clamp(s.paddle+52,10,W-10),PY-250);ctx.stroke();ctx.setLineDash([]);}
}
function tick(t){let dt=Math.min(.05,(t-time)/1000);time=t;const before=s.phase;if(!paused){if(keys.has('arrowleft')||keys.has('a'))s.target-=dt*540;if(keys.has('arrowright')||keys.has('d'))s.target+=dt*540;s.target=E.clamp(s.target,0,E.W);acc+=dt;while(acc>=E.STEP){E.step(s);acc-=E.STEP;}}else acc=0;
 if(s.phase!==before){save();renderOverlay();$('status').textContent=s.phase==='clear'?'스테이지 완료':s.phase==='over'?'게임 종료':'공 재발사';beep(s.phase==='clear'?900:220);}if(s.broken>lastFX){if(t-lastNotice>70||typeof lastNotice!=='number'){beep(400+Math.min(500,s.combo*15));if(pref.haptic)navigator.vibrate?.(8);lastNotice=t;}if([10,25,50,100].some(k=>s.combo>=k&&s.combo-(s.broken-lastFX)<k)){s.notice='COMBO '+s.combo+'!';s.noticeTime=1.1;beep(880);}lastFX=s.broken;}else if(s.broken<lastFX)lastFX=s.broken;
 if(t-lastSave>1600){lastSave=t;if(s.started)save();}draw();paintHUD();requestAnimationFrame(tick);}
if(E.MODES[queryMode])switchRun(queryMode,s.diff,'',1,false);selectUI();toggles();settings(false);renderOverlay();paintHUD();layout(true);resize();requestAnimationFrame(tick);
if(parent!==window)parent.postMessage({type:'bv-brick-ready',version:2,revision:'2.2.0'},'*');
if('serviceWorker'in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).catch(()=>{});
})();
