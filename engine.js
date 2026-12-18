/* BRICK BLAST Infinity — original deterministic simulation, no DOM. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.BrickEngine=factory();})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const W=480,H=620,R=5,PY=570,PH=13,STEP=1/240,MAXBALL=48,COLS=14,ROWS=13,BX=10,BY=28,CW=33,CH=21;
const DIFF={easy:{label:'초보',speed:300,wide:121,lives:5,hp:0},normal:{label:'중수',speed:370,wide:104,lives:3,hp:1},hard:{label:'고수',speed:447,wide:84,lives:2,hp:2}};
const MODES={classic:'클래식',blast:'멀티볼',maze:'미로 돌파',endless:'무한 도전',zen:'힐링'};
const THEMES=['Crystal','Cosmos','Gold','Glacier','Ember','Aurora'];
const POWER=['split','plus','bomb','wide','pierce','shield','laser','slow','magnet'];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function rng(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
function hash(s){let h=2166136261;for(const c of String(s))h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;}
function day(){return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}
function board(mode,stage,diff,seed){
 const r=rng(seed),blocks=[],level=stage-1,pattern=level%10,rows=mode==='blast'?12:mode==='zen'?8:Math.min(13,7+Math.floor(level/12)+(mode==='maze'?2:0));
 for(let y=0;y<rows;y++)for(let x=0;x<COLS;x++){
  let a=Math.abs(x-6.5),b=Math.abs(y-(rows-1)/2),keep=true;
  if(mode==='maze'){keep=(y%3!==1||((x+Math.floor(level/3))%6<2)) && (x!==((level+y*2)%COLS));}
  else if(mode!=='blast'){
   switch(pattern){case 0:keep=y<5||a>3;break;case 1:keep=a+b<8;break;case 2:keep=(x+y)%4!==0;break;case 3:keep=a>2||y<2;break;case 4:keep=(x%5!==2||y%3===0);break;case 5:keep=a<6-b*.65;break;case 6:keep=(x+y*2+level)%7>1;break;case 7:keep=y%3!==2||a<2;break;case 8:keep=a>Math.abs(y-3)*.8;break;case 9:keep=r()>.16;break;}
  }else keep=r()>.07;
  if(!keep)continue;
  const hp=mode==='zen'?1:clamp(1+(r()<(.05+Math.min(level,80)/150)?1:0)+(r()<.13*DIFF[diff].hp?1:0)+(mode==='maze'&&y%3===0&&r()<.3?1:0),1,5);
  const boss=stage%10===0&&y===0&&x>=5&&x<=8;
  blocks.push({x:BX+x*CW,y:BY+y*CH,w:CW-3,h:CH-3,c:x,r:y,hp:boss?6:hp,max:boss?6:hp,kind:boss?'boss':(r()<.055?'burst':'normal'),color:(y+Math.floor(level/4))%6});
 }
 return blocks;
}
function make(mode='classic',diff='easy',stage=1,daily=''){
 if(!MODES[mode]||!DIFF[diff])throw Error('mode');
 const seed=hash(mode+'|'+diff+'|'+stage+'|'+daily);
 const blocks=board(mode,stage,diff,seed);
 return {v:2,mode,diff,stage,daily,seed,rand:seed||1,phase:'ready',score:0,lives:DIFF[diff].lives,elapsed:0,paddle:W/2,target:W/2,balls:[],blocks,total:blocks.length,broken:0,combo:0,maxCombo:0,lastHit:-99,items:[],fx:[],effects:{wide:0,pierce:0,slow:0,magnet:0,laser:0,shield:0},lost:0,notice:'',noticeTime:0,quiet:0,started:false,reported:false};
}
function rnd(s){s.rand=(Math.imul(s.rand,1664525)+1013904223)>>>0;return s.rand/4294967296;}
function width(s){return DIFF[s.diff].wide*(s.effects.wide>0?1.44:1);}
function speed(s){return Math.min(650,DIFF[s.diff].speed+Math.min(180,(s.stage-1)*4))*(s.effects.slow>0?.68:1);}
function normalize(s,b){let a=Math.atan2(b.vy,b.vx);if(Math.abs(Math.sin(a))<.24)a=(b.vx<0?Math.PI:0)+(b.vx<0?-1:1)*(b.vy<0?-1:1)*.25;let v=speed(s);b.vx=Math.cos(a)*v;b.vy=Math.sin(a)*v;}
function ball(s,x,y,angle){const v=speed(s);return{x,y,vx:Math.cos(angle)*v,vy:Math.sin(angle)*v,stuck:false};}
function launch(s){
 if(s.phase==='ready'){s.started=true;s.phase='play';s.balls=[ball(s,s.paddle,PY-R-1,-Math.PI/2+.21)];if(s.mode==='blast')s.balls.push(ball(s,s.paddle-12,PY-R-1,-1.9),ball(s,s.paddle+12,PY-R-1,-1.13));}
 else if(s.phase==='play')for(const b of s.balls)if(b.stuck){b.stuck=false;b.y=PY-R-2;b.vy=-speed(s);b.vx=speed(s)*.25;normalize(s,b);}
}
function notify(s,t){s.notice=t;s.noticeTime=2.0;}
function effect(s,x,y,k){if(s.fx.length<120)s.fx.push({x,y,k,t:.48});}
function drop(s,b,force){if(!force&&rnd(s)>(s.mode==='blast'?.24:s.mode==='zen'?.22:s.diff==='easy'?.18:s.diff==='normal'?.13:.10))return;
 if(s.items.length>=12)return;let k=force||POWER[Math.floor(rnd(s)*POWER.length)];s.items.push({x:b.x+b.w/2,y:b.y+b.h/2,k});}
function breakBrick(s,b,secondary=false){if(b.hp<=0)return false;b.hp--;s.lastHit=s.elapsed;s.combo=s.combo+1;s.maxCombo=Math.max(s.maxCombo,s.combo);s.score+=5;
 if(b.hp>0){effect(s,b.x+b.w/2,b.y+b.h/2,'hit');return false;}
 s.broken++;s.score+=20+Math.min(100,s.combo*2);effect(s,b.x+b.w/2,b.y+b.h/2,'break');drop(s,b,s.broken===1&&s.mode==='blast'?'split':undefined);
 if(b.kind==='burst'&&!secondary){effect(s,b.x+b.w/2,b.y+b.h/2,'burst');for(const n of s.blocks)if(n.hp>0&&Math.abs(n.c-b.c)<=1&&Math.abs(n.r-b.r)<=1)breakBrick(s,n,true);}
 return true;}
function power(s,k){
 const names={split:'×3 멀티볼',plus:'+5 추가볼',bomb:'폭탄',wide:'확장 패들',pierce:'관통볼',shield:'보호막',laser:'레이저',slow:'슬로모션',magnet:'자석 패들'};
 notify(s,names[k]||k);
 if(k==='split'||k==='plus'){let original=s.balls.filter(b=>!b.stuck);if(!original.length)original=[ball(s,s.paddle,PY-R-2,-1.5)];let n=k==='split'?Math.max(2,original.length*2):5;for(let i=0;i<n&&s.balls.length<MAXBALL;i++){let a=original[i%original.length];s.balls.push(ball(s,a.x,a.y,Math.atan2(a.vy,a.vx)+(i%2?1:-1)*(.25+(i%5)*.12)));}}
 else if(k==='bomb'){let living=s.blocks.filter(b=>b.hp>0).sort((a,b)=>b.y-a.y);if(living.length){let b=living[Math.floor(rnd(s)*Math.min(14,living.length))];for(const n of living)if(Math.abs(n.c-b.c)<=1&&Math.abs(n.r-b.r)<=1){breakBrick(s,n,true);if(n.hp>0)breakBrick(s,n,true);}effect(s,b.x,b.y,'burst');}}
 else if(k==='shield')s.effects.shield=Math.min(3,s.effects.shield+1);
 else if(k in s.effects)s.effects[k]=k==='laser'?8:10;
}
function sweep(x,y,vx,vy,t,b){
 let x0=b.x-R,x1=b.x+b.w+R,y0=b.y-R,y1=b.y+b.h+R;
 let ax=-Infinity,bx=Infinity,ay=-Infinity,by=Infinity;
 if(Math.abs(vx)<1e-8){if(x<x0||x>x1)return null;}else{ax=(x0-x)/vx;bx=(x1-x)/vx;if(ax>bx)[ax,bx]=[bx,ax];}
 if(Math.abs(vy)<1e-8){if(y<y0||y>y1)return null;}else{ay=(y0-y)/vy;by=(y1-y)/vy;if(ay>by)[ay,by]=[by,ay];}
 const enter=Math.max(ax,ay),exit=Math.min(bx,by);
 if(enter>exit||exit<0||enter>t||enter<-.0001)return null;
 return {t:Math.max(0,enter),nx:ax>ay?(vx>0?-1:1):0,ny:ax>ay?0:(vy>0?-1:1)};
}
function step(s,dt=STEP){
 if(s.phase!=='play'&&s.phase!=='ready')return;
 s.paddle=clamp(s.target,width(s)/2,W-width(s)/2);
 if(s.phase==='ready')return;
 s.elapsed+=dt;s.noticeTime=Math.max(0,s.noticeTime-dt);
 for(const k of Object.keys(s.effects))if(k!=='shield')s.effects[k]=Math.max(0,s.effects[k]-dt);
 if(s.elapsed-s.lastHit>1.7)s.combo=0;
 for(const f of s.fx)f.t-=dt;s.fx=s.fx.filter(f=>f.t>0);
 let grid=new Map();for(const b of s.blocks)if(b.hp>0)grid.set(b.r*COLS+b.c,b);
 for(const b of s.balls){
  if(b.stuck){b.x=s.paddle;b.y=PY-R-1;if(s.effects.magnet<=0){b.stuck=false;b.vy=-speed(s);b.vx=100;}continue;}
  normalize(s,b);let remain=dt,loops=0;
  while(remain>1e-6&&loops++<5){
   let h=null,consider=(v,k,brick)=>{if(v&&v.t>=-1e-7&&v.t<=remain&&(!h||v.t<h.t))h={...v,k,brick};};
   if(b.vx<0)consider({t:(R-b.x)/b.vx,nx:1,ny:0},'wall');
   if(b.vx>0)consider({t:(W-R-b.x)/b.vx,nx:-1,ny:0},'wall');
   if(b.vy<0)consider({t:(R-b.y)/b.vy,nx:0,ny:1},'wall');
   if(b.vy>0){
    let t=(PY-R-b.y)/b.vy;let x=b.x+b.vx*t;
    if(x>=s.paddle-width(s)/2-R&&x<=s.paddle+width(s)/2+R)consider({t,nx:0,ny:-1},'paddle');
    if(s.effects.shield>0)consider({t:(H-R-b.y)/b.vy,nx:0,ny:-1},'shield');
   }
   let xmin=clamp(Math.floor((Math.min(b.x,b.x+b.vx*remain)-R-BX)/CW),0,COLS-1),xmax=clamp(Math.floor((Math.max(b.x,b.x+b.vx*remain)+R-BX)/CW),0,COLS-1);
   let ymin=clamp(Math.floor((Math.min(b.y,b.y+b.vy*remain)-R-BY)/CH),0,ROWS-1),ymax=clamp(Math.floor((Math.max(b.y,b.y+b.vy*remain)+R-BY)/CH),0,ROWS-1);
   if(Math.min(b.y,b.y+b.vy*remain)<BY+ROWS*CH+R)for(let y=ymin;y<=ymax;y++)for(let x=xmin;x<=xmax;x++){let q=grid.get(y*COLS+x);if(q&&q.hp>0)consider(sweep(b.x,b.y,b.vx,b.vy,remain,q),'brick',q);}
   if(!h){b.x+=b.vx*remain;b.y+=b.vy*remain;break;}
   const time=Math.max(0,h.t);b.x+=b.vx*time;b.y+=b.vy*time;remain-=time;
   if(h.k==='paddle'){const off=clamp((b.x-s.paddle)/(width(s)/2),-1,1);const a=-Math.PI/2+off*1.10;b.vx=Math.cos(a)*speed(s);b.vy=Math.sin(a)*speed(s);b.y=PY-R-.1;effect(s,b.x,PY,'paddle');if(s.effects.magnet>0){b.stuck=true;break;}}
   else if(h.k==='brick'){breakBrick(s,h.brick);if(s.effects.pierce>0){b.x+=b.vx*.0003;b.y+=b.vy*.0003;remain-=.0003;continue;}else{if(h.nx)b.vx=-b.vx;if(h.ny)b.vy=-b.vy;b.x+=h.nx*.08;b.y+=h.ny*.08;}}
   else{if(h.k==='shield'){s.effects.shield--;effect(s,b.x,H-4,'paddle');}if(h.nx)b.vx=-b.vx;if(h.ny)b.vy=-b.vy;b.x+=h.nx*.08;b.y+=h.ny*.08;}
   remain-=.00001;
  }
  b.x=clamp(b.x,R,W-R);b.y=Math.max(R,b.y);
 }
 s.balls=s.balls.filter(b=>b.y<H+R*3);
 for(const i of s.items){i.y+=105*dt;if(i.y>=PY-8&&i.y<=PY+PH+8&&Math.abs(i.x-s.paddle)<width(s)/2+11){power(s,i.k);i.got=true;}}
 s.items=s.items.filter(i=>!i.got&&i.y<H+20);
 if(s.effects.laser>0&&Math.floor(s.elapsed*2)!==Math.floor((s.elapsed-dt)*2)){let b=s.blocks.filter(b=>b.hp>0&&Math.abs(b.x+b.w/2-s.paddle)<28).sort((a,b)=>b.y-a.y)[0];if(b){breakBrick(s,b);effect(s,b.x+b.w/2,b.y,'laser');}}
 if(s.blocks.every(b=>b.hp<=0)){s.phase='clear';s.score+=500+(s.mode==='zen'?0:s.lives*100);notify(s,'STAGE CLEAR');return;}
 if(!s.balls.length){s.lost++;s.combo=0;if(s.mode!=='zen')s.lives--;s.phase=s.lives<=0?'over':'ready';s.items=[];notify(s,s.phase==='over'?'도전 종료':'공을 다시 발사하세요');}
 if(s.elapsed-s.lastHit>18&&s.blocks.filter(b=>b.hp>0).length<=4){let b=s.blocks.find(b=>b.hp>0);if(b){breakBrick(s,b);notify(s,'마지막 벽돌 도우미');}}
}
function valid(s){return !!(s&&s.v===2&&MODES[s.mode]&&DIFF[s.diff]&&Number.isInteger(s.stage)&&s.stage>=1&&s.stage<=100000&&['ready','play','clear','over'].includes(s.phase)&&Array.isArray(s.blocks)&&s.blocks.length<=COLS*ROWS&&s.blocks.every(b=>[b.x,b.y,b.w,b.h,b.hp,b.c,b.r].every(Number.isFinite)&&b.hp>=0&&b.hp<=6&&b.c>=0&&b.c<COLS&&b.r>=0&&b.r<ROWS)&&Array.isArray(s.balls)&&s.balls.length<=MAXBALL&&s.balls.every(b=>[b.x,b.y,b.vx,b.vy].every(Number.isFinite))&&Array.isArray(s.items)&&s.items.length<=12&&s.effects&&Object.keys(make().effects).every(k=>Number.isFinite(s.effects[k]))&&[s.score,s.elapsed,s.lives,s.paddle,s.target,s.total,s.broken,s.maxCombo,s.combo,s.rand,s.lastHit].every(Number.isFinite));}
return {W,H,R,PY,PH,STEP,MAXBALL,DIFF,MODES,THEMES,POWER,make,step,launch,power,width,speed,board,hash,day,valid,sweep,clamp};
});
