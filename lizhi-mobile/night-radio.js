/* Night Radio: a visual-only extension of the existing player. No audio routing
   or remote media downloads. Local imported blobs may be decoded for analysis. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const audio = $('audio'), trigger = $('night-radio-open');
  if (!audio || !trigger) return;
  const style = document.createElement('style');
  style.textContent = `
    .extra-spaces{display:flex;gap:8px;flex-wrap:wrap;margin:16px 0 0}
    .extra-spaces a,.extra-spaces button{display:inline-flex;align-items:center;gap:8px;padding:9px 14px;border:1px solid var(--edge);border-radius:22px;color:var(--accent2);background:var(--panel);font-size:12px;text-decoration:none}
    .nr{position:fixed;inset:0;z-index:70;background:#080e17;color:#f3eee6;display:flex;flex-direction:column;overflow:hidden;isolation:isolate;font-family:inherit}
    .nr[hidden]{display:none!important}
    .nr canvas{position:absolute;inset:0;width:100%;height:100%;z-index:-2}
    .nr:after{content:'';position:absolute;inset:0;z-index:-1;pointer-events:none;background:linear-gradient(180deg,rgba(5,9,15,.88),transparent 35%,transparent 48%,rgba(5,9,15,.93))}
    .nr-head{display:flex;justify-content:space-between;align-items:center;padding:calc(18px + env(safe-area-inset-top,0px)) 22px 12px}
    .nr-mark{font-size:10px;letter-spacing:.19em;color:#edb39e}
    .nr-btn{color:inherit;background:#17202bb5;border:1px solid #f0d1b82a;padding:10px 15px;border-radius:24px;min-height:42px;font:inherit;font-size:13px}
    .nr-heading{padding:32px 26px 0;max-width:780px}
    .nr-heading h2{font-size:clamp(36px,7vw,72px);font-weight:600;letter-spacing:.08em;margin:0 0 9px;text-shadow:0 2px 28px #020507}
    .nr-heading p{color:#c6c2bb;margin:0;font-size:13px;letter-spacing:.12em}
    .nr-bottom{margin-top:auto;padding:24px 24px calc(24px + env(safe-area-inset-bottom,0px));width:100%;max-width:600px;align-self:center}
    .nr-meta{min-width:0;padding:18px 18px 17px;border-radius:18px;background:#111923d6;border:1px solid #e8c3ad20;box-shadow:0 10px 36px #0005}
    .nr-kicker{font-size:10px;color:#d6a28b;letter-spacing:.16em}
    .nr-name{display:block;margin:8px 0 4px;font-size:23px;font-weight:600;overflow-wrap:anywhere}
    .nr-artist{font-size:13px;color:#b1b7be}
    .nr-trackline{margin-top:16px;display:flex;gap:10px;align-items:center;font-size:11px;color:#b1b7be;font-variant-numeric:tabular-nums}
    .nr-trackline input{flex:1;min-width:0;accent-color:#e58d66;width:100%}
    .nr-controls{display:flex;justify-content:center;align-items:center;gap:24px;margin:15px 0 9px}
    .nr-controls button{width:44px;height:44px;border-radius:50%;padding:0;display:grid;place-items:center;font-size:20px}
    .nr-controls #nr-play{width:55px;height:55px;background:#edab8d;color:#10131a;border:0}
    .nr-btn:disabled{opacity:.35;cursor:default}
    .nr-note{font-size:10px;text-align:center;color:#b1b7be;line-height:1.5;margin:5px 0 0}
    @media(prefers-reduced-motion:reduce){.nr *{scroll-behavior:auto!important}}
  `;
  document.head.append(style);
  const overlay = document.createElement('section');
  overlay.id = 'night-radio';
  overlay.className = 'nr'; overlay.hidden = true;
  overlay.setAttribute('role','dialog'); overlay.setAttribute('aria-modal','true'); overlay.setAttribute('aria-label','深夜电台');
  overlay.innerHTML = `
    <canvas id="nr-canvas" aria-hidden="true"></canvas>
    <header class="nr-head"><button class="nr-btn" id="nr-close" type="button">‹ 返回</button><span class="nr-mark">NIGHT / RADIO</span><button class="nr-btn" id="nr-motion" type="button" aria-pressed="true">雨景开</button></header>
    <div class="nr-heading"><h2>深夜电台</h2><p>今晚，留一盏灯。</p></div>
    <div class="nr-bottom"><div class="nr-meta"><div class="nr-kicker">NOW PLAYING</div>
      <strong id="nr-name" class="nr-name">先选一首歌</strong><div id="nr-artist" class="nr-artist">想听就听</div>
      <div class="nr-trackline"><span id="nr-time">0:00</span><input id="nr-seek" aria-label="电台播放进度" type="range" min="0" max="1000" value="0" disabled><span id="nr-duration">0:00</span></div>
      <div class="nr-controls"><button class="nr-btn" id="nr-back" aria-label="上一首" type="button">⏮</button><button class="nr-btn" id="nr-play" aria-label="播放" type="button">▶</button><button class="nr-btn" id="nr-next" aria-label="下一首" type="button">⏭</button></div>
      <p class="nr-note" id="nr-note">雨夜氛围 · 跟随播放状态</p>
    </div></div>`;
  document.body.append(overlay);
  const canvas=$('nr-canvas'), ctx=canvas.getContext('2d');
  let width=0,height=0,dpr=1,backdrop=null,raindrops=[],windows=[],roof=[],frame=0,last=0,priorBodyOverflow='',moving=!matchMedia('(prefers-reduced-motion: reduce)').matches;
  let energy=null,energySource='',analysisSerial=0,smooth=0,analysisFailed=false;
  function seeded(seed) { return () => ((seed = Math.imul(1664525,seed)+1013904223|0)>>>0)/4294967296; }
  function resize(){
    const r=overlay.getBoundingClientRect(); width=Math.max(1,r.width);height=Math.max(1,r.height);dpr=Math.min(devicePixelRatio||1,2);
    canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
    backdrop=document.createElement('canvas');backdrop.width=canvas.width;backdrop.height=canvas.height;
    const c=backdrop.getContext('2d');c.scale(dpr,dpr);
    const rand=seeded(16027), horizon=height*.68;
    const sky=c.createLinearGradient(0,0,0,horizon);sky.addColorStop(0,'#0b101d');sky.addColorStop(.65,'#1e3445');sky.addColorStop(1,'#48606a');c.fillStyle=sky;c.fillRect(0,0,width,height);
    const moonX=width*.73,moonY=height*.29;
    const glow=c.createRadialGradient(moonX,moonY,2,moonX,moonY,Math.min(width,height)*.35);glow.addColorStop(0,'#d7bb9e33');glow.addColorStop(1,'#d7bb9e00');c.fillStyle=glow;c.fillRect(0,0,width,height);
    // Soft rain clouds and three layers of city buildings.
    windows=[];roof=[];
    for(let layer=0;layer<3;layer++){
      const base=horizon+layer*height*.05, scale=[.8,1,1.2][layer];
      let x=-18, palette=['#293b49','#1b2934','#101b25'][layer];
      while(x<width+30){
        const w=(32+rand()*63)*scale,bh=(.08+rand()*(.18+layer*.02))*height;
        const y=base-bh;c.fillStyle=palette;c.fillRect(x,y,w,bh);
        if(rand()>.68){c.fillRect(x+w*.2,y-6,w*.6,6);c.fillRect(x+w*.48,y-21,2,15);}
        c.fillStyle='#ffffff07';c.fillRect(x+1,y,1,bh);
        const step=(8+layer*2);
        for(let wy=y+9;wy<base-9;wy+=step+5){
          for(let wx=x+7;wx<x+w-6;wx+=step+5){
            if(rand()<.30 && !(layer<2&&wy>base-height*.05)){
              const warm=rand()>.25;
              c.fillStyle=warm?'#bd8c5d48':'#86b9cb38';c.fillRect(wx,wy,step*.48,step*.55);
              if(layer===2&&rand()<.22)windows.push({x:wx,y:wy,w:step*.48,h:step*.55,phase:rand()*6.28,warm});
            }
          }
        }
        x+=w+2+rand()*8;
      }
    }
    const water=c.createLinearGradient(0,horizon,0,height);water.addColorStop(0,'#0a1523');water.addColorStop(1,'#070b14');c.fillStyle=water;c.fillRect(0,horizon+height*.105,width,height);
    for(let i=0;i<90;i++){const x=rand()*width,y=horizon+height*.105+rand()*height*.12;c.fillStyle=i%4===0?'#e9a66d18':'#657d8520';c.fillRect(x,y,4+rand()*30,1+rand()*2)}
    // Foreground window frame, glass and sill.
    c.fillStyle='#050a12b3';c.fillRect(width*.49,0,Math.max(3,width*.006),height*.79);
    c.fillStyle='#0b1018';c.fillRect(0,height*.79,width,height*.022);c.fillStyle='#56636a38';c.fillRect(0,height*.79,width,2);
    raindrops=Array.from({length:Math.min(260,Math.floor(width*height/3000)+65)},()=>({x:rand()*width,y:rand()*height,len:8+rand()*32,speed:100+rand()*290,a:.08+rand()*.23}));
    draw(0,0);
  }
  function draw(t,dt){
    if(!ctx||!backdrop)return;
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.drawImage(backdrop,0,0,width,height);
    const active=!audio.paused&&!audio.ended;
    let target=0;
    if(active&&energy&&energySource===audio.currentSrc){target=energy[Math.min(energy.length-1,Math.floor(audio.currentTime*20))]||0}
    else if(active)target=.23+Math.sin(audio.currentTime*.68)*.09; // ambience, not a beat detector.
    smooth+=(target-smooth)*.16;
    for(const w of windows){const a=.12+smooth*.53+Math.max(0,Math.sin(t*.0005+w.phase))*.08;ctx.fillStyle=w.warm?'rgba(255,187,106,'+a+')':'rgba(153,213,235,'+a*.66+')';ctx.fillRect(w.x,w.y,w.w,w.h)}
    if(moving){ctx.lineWidth=1;for(const p of raindrops){p.y+=p.speed*dt;p.x-=p.speed*dt*.16;if(p.y>height+40){p.y=-40;p.x=Math.random()*width}if(p.x<-35)p.x=width+35;ctx.strokeStyle='rgba(189,220,236,'+p.a+')';ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(p.x-p.len*.17,p.y+p.len);ctx.stroke()}}
  }
  function animate(t){if(overlay.hidden)return;if(!last||t-last>=32){const dt=Math.min((t-last||32)/1000,.08);last=t;draw(t,dt)}frame=requestAnimationFrame(animate)}
  function refresh(){
    if(overlay.hidden)return;
    $('nr-name').textContent=$('mini-title').textContent;
    $('nr-artist').textContent=$('mini-sub').textContent;
    $('nr-time').textContent=$('mini-time').textContent;$('nr-duration').textContent=$('mini-duration').textContent;
    const valid=Number.isFinite(audio.duration)&&audio.duration>0;
    $('nr-seek').disabled=!valid;
    if(document.activeElement!==$('nr-seek'))$('nr-seek').value=valid?String(audio.currentTime/audio.duration*1000):'0';
    for(const [a,b] of [['nr-back','mini-prev'],['nr-next','mini-next'],['nr-play','mini-play']])$(a).disabled=$(b).disabled;
    $('nr-play').textContent=audio.paused?'▶':'Ⅱ';$('nr-play').setAttribute('aria-label',audio.paused?'播放':'暂停');
    const blob=audio.currentSrc.startsWith('blob:');
    $('nr-note').textContent=blob&&energy&&energySource===audio.currentSrc?'本地音频能量驱动灯光 · 不上传':blob&&!analysisFailed?'正在分析本地音频…':'雨夜氛围 · 跟随播放状态（非音频节拍）';
  }
  async function analyzeLocal(){
    const src=audio.currentSrc;
    if(src===energySource)return;
    const seq=++analysisSerial;energySource=src;energy=null;analysisFailed=false;
    if(!src.startsWith('blob:'))return; // Never retrieve external music for analysis.
    let ac;
    try{
      const response=await fetch(src);const blob=await response.blob();
      if(blob.size>30*1024*1024||seq!==analysisSerial)throw new Error('analysis unavailable');
      const AudioCtx=window.AudioContext||window.webkitAudioContext;
      if(!AudioCtx)throw new Error('no decoder');
      ac=new AudioCtx();const data=await ac.decodeAudioData(await blob.arrayBuffer());
      if(seq!==analysisSerial)return;
      const pcm=data.getChannelData(0),step=Math.max(1,Math.floor(data.sampleRate/20)),count=Math.ceil(pcm.length/step);
      const out=new Float32Array(count);let max=.01;
      for(let i=0;i<count;i++){let sum=0,n=0;for(let j=i*step;j<Math.min((i+1)*step,pcm.length);j+=8){sum+=pcm[j]*pcm[j];n++}out[i]=Math.sqrt(sum/Math.max(n,1));max=Math.max(max,out[i]);}
      for(let i=0;i<count;i++)out[i]=Math.min(1,out[i]/max);
      if(seq===analysisSerial)energy=out;
    }catch{if(seq===analysisSerial)analysisFailed=true}
    finally{if(ac)ac.close().catch(()=>{});refresh()}
  }
  function open(){
    if(!overlay.hidden)return;overlay.hidden=false;priorBodyOverflow=document.body.style.overflow;document.body.style.overflow='hidden';resize();refresh();analyzeLocal();last=0;frame=requestAnimationFrame(animate);$('nr-close').focus();
  }
  function close(){if(overlay.hidden)return;overlay.hidden=true;cancelAnimationFrame(frame);document.body.style.overflow=priorBodyOverflow;trigger.focus()}
  trigger.addEventListener('click',open);$('nr-close').addEventListener('click',close);
  $('nr-motion').textContent=moving?'雨景开':'雨景关';$('nr-motion').setAttribute('aria-pressed',String(moving));
  $('nr-motion').addEventListener('click',()=>{moving=!moving;$('nr-motion').textContent=moving?'雨景开':'雨景关';$('nr-motion').setAttribute('aria-pressed',String(moving));draw(performance.now(),0)});
  for(const [a,b] of [['nr-back','mini-prev'],['nr-next','mini-next'],['nr-play','mini-play']])$(a).addEventListener('click',()=>{$(b).click();refresh()});
  $('nr-seek').addEventListener('input',()=>{if(Number.isFinite(audio.duration)&&audio.duration>0)audio.currentTime=Number($('nr-seek').value)/1000*audio.duration});
  for(const event of ['play','pause','timeupdate','loadedmetadata','durationchange','ended','emptied'])audio.addEventListener(event,()=>{if(!overlay.hidden){refresh();if(event==='loadedmetadata'||event==='play')analyzeLocal()}});
  const observer=new MutationObserver(refresh);observer.observe($('mini-title'),{childList:true,subtree:true});observer.observe($('mini-sub'),{childList:true,subtree:true});observer.observe($('mini-play'),{attributes:true,attributeFilter:['disabled']});
  window.addEventListener('resize',()=>{if(!overlay.hidden)resize()});
  document.addEventListener('keydown',e=>{if(overlay.hidden)return;if(e.key==='Escape'){e.preventDefault();close()}else if(e.key==='Tab'){const el=[...overlay.querySelectorAll('button:not(:disabled),input:not(:disabled)')];if(e.shiftKey&&document.activeElement===el[0]){e.preventDefault();el.at(-1)?.focus()}else if(!e.shiftKey&&document.activeElement===el.at(-1)){e.preventDefault();el[0]?.focus()}}});
})();
