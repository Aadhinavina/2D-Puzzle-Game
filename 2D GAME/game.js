const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const ui = {
 menu:document.getElementById('menu'), levelSelect:document.getElementById('levelSelect'), instructions:document.getElementById('instructions'),
 pause:document.getElementById('pausePanel'), phase:document.getElementById('phasePanel'), level:document.getElementById('levelPanel'), victory:document.getElementById('victoryPanel')
};

const G = {
 mode:'menu', levelIndex:0, phaseIndex:0, unlockedLevel:0, completed:new Set(),
 selected:null, route:[], symbols:[], particles:[], blockers:[], message:'', messageTimer:0,
 paused:false, sound:true, resources:Infinity, phaseDelivered:new Set(), between:false,
 phaseJustLoaded:false
};

let phaseStartTitleShown=false;

function resize(){
 const dpr=Math.min(window.devicePixelRatio||1,2);
 canvas.width=1280*dpr; canvas.height=720*dpr; canvas.style.width='100vw'; canvas.style.height='100vh';
 ctx.setTransform(dpr,0,0,dpr,0,0);
}
window.addEventListener('resize',resize); resize();

function showOnly(panel){Object.values(ui).forEach(p=>p.classList.add('hidden')); if(panel) panel.classList.remove('hidden');document.getElementById('gameLevelsBtn').classList.toggle('hidden',G.mode!=='game')}
function setMenu(){G.mode='menu';G.paused=false;showOnly(ui.menu);document.getElementById('gameLevelsBtn').classList.add('hidden')}
function openLevelSelect(){buildLevelGrid();G.mode='levelSelect';showOnly(ui.levelSelect);const levelsBtn=document.getElementById('gameLevelsBtn');if(levelsBtn)levelsBtn.classList.add('hidden')}
function openInstructions(){G.mode='instructions';showOnly(ui.instructions)}

function buildLevelGrid(){
 const grid=document.getElementById('levelGrid');grid.innerHTML='';
 grid.style.gridTemplateColumns='repeat(5, 140px)';
 LEVELS.forEach((lv,i)=>{
  const b=document.createElement('button');
  b.className='level-card'+(G.completed.has(i*4+3)?' done':'');
  b.style.width='140px';b.style.height='82px';b.style.lineHeight='1.15';b.style.whiteSpace='normal';
  b.innerHTML='<span style="font-size:18px">LEVEL '+(i+1)+'</span><br><small style="font-size:10px">'+lv.difficulty+'</small>';
  b.onclick=()=>startLevel(i,0);grid.appendChild(b);
 });
}

document.getElementById('playBtn').onclick=()=>startLevel(G.unlockedLevel,0);
document.getElementById('levelsBtn').onclick=openLevelSelect;
document.getElementById('levelBackBtn').onclick=()=>{G.mode='menu';setMenu()};
document.getElementById('instructionsBtn').onclick=openInstructions;
document.getElementById('instructionsBackBtn').onclick=setMenu;
document.getElementById('soundBtn').onclick=e=>{G.sound=!G.sound;e.currentTarget.textContent='♪ '+(G.sound?'On':'Off')};
document.getElementById('resumeBtn').onclick=()=>{G.paused=false;showOnly(null)};
document.getElementById('pauseRestartBtn').onclick=()=>{G.paused=false;loadPhase(G.levelIndex,G.phaseIndex)};
document.getElementById('pauseMenuBtn').onclick=setMenu;
document.getElementById('gameLevelsBtn').onclick=openLevelSelect;

function startLevel(levelIndex,phaseIndex){G.levelIndex=levelIndex;G.phaseIndex=phaseIndex;loadPhase(levelIndex,phaseIndex)}

function loadPhase(l,p){
 G.levelIndex=l;G.phaseIndex=p;G.mode='game';G.paused=false;G.selected=null;G.route=[];G.symbols=[];G.particles=[];G.phaseDelivered=new Set();G.between=false;G.message='';
 const lv=LEVELS[l], ph=lv.phases[p];
 G.nodes=JSON.parse(JSON.stringify(ph.nodes));Object.values(G.nodes).forEach(n=>n.type==='mirror'&&(n.typeMirror=n.initial));
 G.edges=JSON.parse(JSON.stringify(ph.edges||[]));G.resources=ph.resource||((l>=3)?4:Infinity);G.blockers=(ph.blockers||[]).map((b,i)=>({...b,dir:i%2?-1:1,phase:i}));
 showOnly(null);showPhaseIntro(ph,p+1);
}

function showPhaseIntro(ph,number){
 document.getElementById('phaseBadge').textContent='PHASE '+(number)+' • LEVEL '+(G.levelIndex+1);
 document.getElementById('phaseTitle').textContent=ph.title;
 document.getElementById('phaseObjective').textContent=ph.objective+' '+(ph.hint||'');
 showOnly(ui.phase);
 document.getElementById('phaseContinueBtn').onclick=()=>showOnly(null);
}

function nodeAt(x,y){
 for(const [id,n] of Object.entries(G.nodes)){if(Math.hypot(x-n.x,y-n.y)<34)return id}return null;
}

canvas.addEventListener('click',e=>{
 if(G.mode!=='game'||G.paused)return;
 const r=canvas.getBoundingClientRect();
 const x=(e.clientX-r.left)*1280/r.width,y=(e.clientY-r.top)*720/r.height;
 const id=nodeAt(x,y); if(id) clickNode(id);
});

function clickNode(id){
 const n=G.nodes[id];
 if(n.type==='mirror'){G.selected=id;G.message='Mirror selected — click it again or press Arrow keys to rotate';G.messageTimer=160;return}
 if(n.type==='source'||n.type==='container'||n.type==='receiver'){
  if(G.route.length===0){if(n.type==='source')G.route=[id];else G.message='Start at a source container';G.messageTimer=120}
  else{
   const last=G.route[G.route.length-1];
   if(last===id)return;
   if(isConnected(last,id)||isConnected(id,last))G.route.push(id);else{G.message='Those regions are not connected';G.messageTimer=120}
  }
 }
}

function isConnected(a,b){return G.edges.some(e=>(e[0]===a&&e[1]===b)||(e[1]===a&&e[0]===b))}

function rotateMirror(id){
 const n=G.nodes[id];if(n&&n.type==='mirror'){n.typeMirror=n.typeMirror==='/'?'\\':'/';G.message='Mirror '+id+' rotated to '+n.typeMirror;G.messageTimer=100;beep(440,.04)}
}

function blockersClearAlong(route){
 for(const b of G.blockers){
  for(let i=0;i<route.length-1;i++){const a=G.nodes[route[i]],c=G.nodes[route[i+1]];if(Mechanics.segmentIntersectsRect(a.x,a.y,c.x,c.y,{x:b.x,y:b.y,w:b.w,h:b.h}))return false}
 }
 return true;
}

function activateSiphon(){
 if(G.mode!=='game'||G.paused||G.between)return;
 if(G.resources<=0){G.message='RESOURCE LIMIT — No siphon activations remain';G.messageTimer=180;beep(90,.12);return}
 if(G.route.length<2){G.message='Select a source and connected destination';G.messageTimer=120;return}
 if(!blockersClearAlong(G.route)){G.message='BLOCKER WARNING — The flow corridor is obstructed';G.messageTimer=180;beep(110,.12);return}
 const ph=LEVELS[G.levelIndex].phases[G.phaseIndex];
 let task=ph.tasks.find(t=>arraysMatch(G.route,t.route));
 if(!task){G.message='Incorrect flow path';G.messageTimer=140;return}
 if(G.resources!==Infinity)G.resources--;
 let dir=task.start;
 const travel=[];
 for(let i=0;i<G.route.length;i++){
  const id=G.route[i],n=G.nodes[id];travel.push({x:n.x,y:n.y});
  if(n.type==='mirror')dir=Mechanics.reflect(dir,n.typeMirror);
 }
 const endId=G.route[G.route.length-1];const recv=G.nodes[endId];
 const key=G.route.join('>');
 G.symbols.push({route:[...G.route],travel:[...travel],dir:dir,progress:0,index:0,speed:.006,endId,key,rejected:false});
 G.route=[];G.message='Siphoning courier...';G.messageTimer=160;
}

function arraysMatch(a,b){return a.length===b.length&&a.every((v,i)=>v===b[i])}

function updateSymbol(s){
 s.progress+=s.speed*(G.blockers.length?1:1);
 if(s.progress>=1){s.index++;s.progress=0;if(s.index>=s.route.length-1){s.done=true;settleSymbol(s)}}
}

function settleSymbol(s){
 const ph=LEVELS[G.levelIndex].phases[G.phaseIndex];const task=ph.tasks.find(t=>arraysMatch(s.route,t.route));
 if(task&&s.dir===task.need){if(!G.phaseDelivered.has(s.route.join('>')))G.phaseDelivered.add(s.route.join('>'));G.message='CORRECT — '+s.dir+' symbol delivered';G.messageTimer=150;burst(G.nodes[s.endId].x,G.nodes[s.endId].y,'#72f0bd');beep(660,.08);}
 else{G.message='REJECTED — Receiver requires '+(task?task.need:'matching')+' orientation';G.messageTimer=180;burst(G.nodes[s.endId].x,G.nodes[s.endId].y,'#ff7d7d');beep(150,.14)}
 G.symbols=G.symbols.filter(x=>x!==s);
 setTimeout(checkPhaseComplete,350);
}

function checkPhaseComplete(){
 const tasks=LEVELS[G.levelIndex].phases[G.phaseIndex].tasks;
 if(tasks.every(t=>G.phaseDelivered.has(t.route.join('>'))))completePhase();
 else if(G.resources!==Infinity&&G.resources===0)G.message='RESOURCE EXHAUSTED — Press R to restart';G.messageTimer=Infinity;
}

function completePhase(){
 if(G.between)return;G.between=true;
 setTimeout(()=>{
  G.completed.add(G.levelIndex*4+G.phaseIndex); 
  if(G.phaseIndex<3){
   document.getElementById('levelCompleteTitle').textContent='Phase '+(G.levelIndex*4+G.phaseIndex+1)+' Complete';
   document.getElementById('levelCompleteText').textContent='Courier route secured. Proceed to the next challenge.';
   document.getElementById('levelContinueBtn').textContent='Next Phase';
   document.getElementById('levelContinueBtn').onclick=()=>{G.phaseIndex++;loadPhase(G.levelIndex,G.phaseIndex)};
   showOnly(ui.level);
  }else if(G.levelIndex<4){
   G.unlockedLevel=Math.max(G.unlockedLevel,G.levelIndex+1);
   document.getElementById('levelCompleteTitle').textContent='Level '+(G.levelIndex+1)+' Complete';
   document.getElementById('levelCompleteText').textContent='All deliveries in '+LEVELS[G.levelIndex].name+' are secured.';
   document.getElementById('levelContinueBtn').textContent='Next Level';
   document.getElementById('levelContinueBtn').onclick=()=>startLevel(G.levelIndex+1,0);
   showOnly(ui.level);
  }else{showOnly(ui.victory)}
 },300);
}

document.getElementById('victoryBtn').onclick=setMenu;

function burst(x,y,color){for(let i=0;i<18;i++)G.particles.push({x,y,vx:(Math.random()-0.5)*4,vy:(Math.random()-.5)*4,r:Math.random()*3+1,c:color,t:40})}

function beep(freq,duration){if(!G.sound)return;try{const ac=beep.ac||(beep.ac=new (window.AudioContext||window.webkitAudioContext)());const o=ac.createOscillator(),g=ac.createGain();o.frequency.value=freq;o.type='sine';g.gain.setValueAtTime(.035,ac.currentTime);g.gain.exponentialRampToValueAtTime(.001,ac.currentTime+duration);o.connect(g).connect(ac.destination);o.start();o.stop(ac.currentTime+duration)}catch(e){}}

window.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&G.mode==='game'){G.paused=!G.paused;G.paused?showOnly(ui.pause):showOnly(null);return}
 if(e.key.toLowerCase()==='r'&&G.mode==='game'){loadPhase(G.levelIndex,G.phaseIndex);return}
 if(e.key===' '){e.preventDefault();activateSiphon();return}
 if(G.mode==='game'&&G.selected&&(e.key.startsWith('Arrow'))){rotateMirror(G.selected);e.preventDefault()}
});

function drawBackground(t){
 ctx.fillStyle='#071225';ctx.fillRect(0,0,1280,720);
 const grad=ctx.createRadialGradient(640,360,40,640,360,650);grad.addColorStop(0,'rgba(28,69,112,.42)');grad.addColorStop(1,'rgba(3,9,23,.1)');ctx.fillRect(0,0,1280,720);
 ctx.strokeStyle='rgba(112,174,220,.035)';ctx.lineWidth=1;
 for(let x=0;x<1280;x+=40){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,720);ctx.stroke()}for(let y=0;y<720;y+=40){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(1280,y);ctx.stroke()}
}

function drawEdges(){
 if(!G.nodes)return;
 ctx.lineWidth=8;ctx.lineCap='round';
 G.edges.forEach(edge=>{const a=G.nodes[edge[0]],b=G.nodes[edge[1]];ctx.strokeStyle='rgba(74,139,188,.14)';ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();ctx.setLineDash([10,16]);ctx.strokeStyle='rgba(116,211,255,.22)';ctx.lineDashOffset=-performance.now()/35;ctx.stroke();ctx.setLineDash([])});
 if(G.route.length>1){ctx.strokeStyle='#69e7ff';ctx.lineWidth=5;ctx.shadowBlur=16;ctx.shadowColor='#69e7ff';ctx.beginPath();G.route.forEach((id,i)=>{const n=G.nodes[id];i?ctx.lineTo(n.x,n.y):ctx.moveTo(n.x,n.y)});ctx.stroke();ctx.shadowBlur=0}
}

function drawNode(id,n,t){
 const glow=Math.sin(t/300+n.x)*.12+.88;
 if(n.type==='source'||n.type==='container'){
  ctx.save();ctx.translate(n.x,n.y);ctx.shadowBlur=22*glow;ctx.shadowColor=n.type==='source'?'#55dfff':'#5b89b9';ctx.fillStyle=n.type==='source'?'rgba(48,177,218,.22)':'rgba(72,111,157,.18)';ctx.strokeStyle=n.type==='source'?'#69e7ff':'#86a8cd';ctx.lineWidth=2;roundRect(-38,-38,76,76,12);ctx.fill();ctx.stroke();ctx.shadowBlur=0;ctx.fillStyle=n.type==='source'?'#69e7ff':'#9fc2df';ctx.beginPath();ctx.arc(0,0,11,0,Math.PI*2);ctx.fill();ctx.fillStyle='#bfefff';ctx.font='700 12px Rajdhani';ctx.textAlign='center';ctx.fillText(n.label||'',0,58);ctx.restore();
 }else if(n.type==='mirror'){
  ctx.save();ctx.translate(n.x,n.y);ctx.strokeStyle=G.selected===id?'#ffd36a':'#b7dffc';ctx.shadowBlur=G.selected===id?18:8;ctx.shadowColor=ctx.strokeStyle;ctx.lineWidth=7;ctx.beginPath();ctx.moveTo(n.typeMirror==='/'?-25:25,-25);ctx.lineTo(n.typeMirror==='/'?25:-25,25);ctx.stroke();ctx.beginPath();ctx.arc(0,0,38,0,Math.PI*2);ctx.strokeStyle='rgba(152,209,244,.22)';ctx.lineWidth=2;ctx.stroke();ctx.shadowBlur=0;ctx.fillStyle='#bfefff';ctx.font='700 12px Rajdhani';ctx.textAlign='center';ctx.fillText(n.label||'',0,58);ctx.restore();
 }else if(n.type==='receiver'){
  const task=LEVELS[G.levelIndex].phases[G.phaseIndex].tasks.find(x=>x.route[x.route.length-1]===id);const done=task&&G.phaseDelivered.has(task.route.join('>'));
  ctx.save();ctx.translate(n.x,n.y);ctx.strokeStyle=done?'#72f0bd':'#ffcf6a';ctx.fillStyle=done?'rgba(74,240,188,.12)':'rgba(255,207,106,.08)';ctx.shadowBlur=done?24:12;ctx.shadowColor=ctx.strokeStyle;ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(-36,-28);ctx.lineTo(36,-28);ctx.lineTo(36,28);ctx.lineTo(-36,28);ctx.closePath();ctx.fill();ctx.stroke();ctx.shadowBlur=0;ctx.fillStyle=ctx.strokeStyle;ctx.font='700 15px Space Mono';ctx.textAlign='center';ctx.fillText(n.need||n.label,0,5);ctx.fillStyle='#aebfd5';ctx.font='700 11px Rajdhani';ctx.fillText(done?'DELIVERED':'REQUIRES',0,56);ctx.restore();
 }
}

function roundRect(x,y,w,h,r){ctx.beginPath();ctx.roundRect(x,y,w,h,r)}

function drawBlockers(){
 G.blockers.forEach(b=>{ctx.save();ctx.fillStyle='rgba(255,180,77,.16)';ctx.strokeStyle='#ffb84d';ctx.lineWidth=3;ctx.shadowBlur=18;ctx.shadowColor='#ff9d35';ctx.fillRect(b.x-b.w/2,b.y-b.h/2,b.w,b.h);ctx.strokeRect(b.x-b.w/2,b.y-b.h/2,b.w,b.h);ctx.fillStyle='#ffca71';ctx.font='700 10px Space Mono';ctx.textAlign='center';ctx.fillText('BLOCK',b.x,b.y+4);ctx.restore()});
}

function updateBlockers(){G.blockers.forEach(b=>{b[b.axis]+=b.dir*.7*b.speed;b.dir*=b[b.axis]>b.range[1]?-1:b[b.axis]<b.range[0]?-1:1})}

function drawSymbols(t){G.symbols.forEach(s=>{updateSymbol(s);const i=Math.min(s.index,s.route.length-1),j=i+1;if(j>=s.route.length)return;const a=s.travel[i],b=s.travel[j];const x=a.x+(b.x-a.x)*s.progress,y=a.y+(b.y-a.y)*s.progress;ctx.save();ctx.shadowBlur=24;ctx.shadowColor='#a9efff';ctx.fillStyle='#dffaff';ctx.beginPath();ctx.arc(x,y,9+Math.sin(t/50)*2,0,Math.PI*2);ctx.fill();ctx.rotate(dirAngle(s.dir));ctx.fillStyle='#69e7ff';ctx.beginPath();ctx.moveTo(15,0);ctx.lineTo(3,-5);ctx.lineTo(3,5);ctx.closePath();ctx.fill();ctx.restore()})}
function dirAngle(d){return {E:0,S:Math.PI/2,W:Math.PI,N:-Math.PI/2}[d]||0}

function drawParticles(){G.particles=G.particles.filter(p=>p.t-->0);G.particles.forEach(p=>{p.x+=p.vx;p.y+=p.vy;p.vy+=.04;ctx.fillStyle=p.c;ctx.globalAlpha=Math.max(p.t/40,0);ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1})}

function drawHUD(){
 const lv=LEVELS[G.levelIndex],ph=lv.phases[G.phaseIndex];
 ctx.fillStyle='rgba(5,13,29,.88)';ctx.fillRect(0,0,1280,82);ctx.strokeStyle='rgba(105,231,255,.12)';ctx.beginPath();ctx.moveTo(0,82);ctx.lineTo(1280,82);ctx.stroke();
 ctx.fillStyle='#69e7ff';ctx.font='700 12px Space Mono';ctx.textAlign='left';ctx.fillText('G1404  /  '+lv.name.toUpperCase(),38,30);
 ctx.fillStyle='#b5c9dc';ctx.font='700 20px Rajdhani';ctx.fillText('LEVEL '+(G.levelIndex+1)+'  •  PHASE '+(G.levelIndex*4+G.phaseIndex+1),38,59);
 ctx.textAlign='right';ctx.fillStyle='#91a7bf';ctx.font='700 12px Rajdhani';ctx.fillText('RESOURCES',1000,27);ctx.fillStyle='#ecfaff';ctx.font='700 20px Space Mono';ctx.fillText(G.resources===Infinity?'∞':G.resources,1000,58);
 ctx.fillStyle='#91a7bf';ctx.font='700 12px Rajdhani';ctx.fillText('DELIVERED',1120,27);ctx.fillStyle='#72f0bd';ctx.font='700 20px Space Mono';ctx.fillText(G.phaseDelivered.size+'/'+ph.tasks.length,1140,58);
 ctx.fillStyle='#91a7bf';ctx.font='700 12px Rajdhani';ctx.fillText('R RESTART  •  ESC PAUSE',1240,58);
 if(G.message&&G.messageTimer>0){ctx.textAlign='center';ctx.fillStyle='rgba(7,18,37,.92)';roundRect(390,630,500,48,8);ctx.fill();ctx.fillStyle=G.message.includes('REJECTED')||G.message.includes('BLOCKER')||G.message.includes('LIMIT')?'#ff9e85':'#c9f6ff';ctx.font='700 15px Rajdhani';ctx.fillText(G.message,640,660);G.messageTimer--}
}

function drawControls(){ctx.fillStyle='rgba(5,13,29,.72)';roundRect(38,660,430,38,7);ctx.fill();ctx.fillStyle='#9db1c7';ctx.font='700 12px Rajdhani';ctx.textAlign='left';ctx.fillText('SPACE  ACTIVATE SIPHON   •   CLICK MIRROR / ARROW KEYS  ROTATE',58,684)}

function loop(t){drawBackground(t);if(G.mode==='game'||G.mode==='levelSelect'||G.mode==='instructions'||G.mode==='pause'||G.mode==='menu'){if(G.nodes){drawEdges();Object.entries(G.nodes).forEach(([id,n])=>drawNode(id,n,t));drawBlockers();drawSymbols(t);drawParticles();drawHUD();drawControls();if(!G.paused&&!G.between)updateBlockers()}}requestAnimationFrame(loop)}
requestAnimationFrame(loop);

// Fix two early-puzzle mirror coordinates and ensure the level dataset can be played.
try{LEVELS[1].phases[3].hint='Set M1 = \\ and M2 = \\; South reflected to East by a \\ mirror.';LEVELS[2].phases[2].hint='Set M1 to /, then set M2 to /.'}catch(e){}
