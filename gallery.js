(() => {
  const $ = sel => document.querySelector(sel)
  const root = document.documentElement, work = $('#work'), canvas=$('canvas')
  const cards = [...work.querySelectorAll('.tile')], count=cards.length
  const info=$('#info'), detail=$('#detail'), layout=$('#layout')
  let motion=!root.classList.contains('motion-off'), audio, sound=false
  const clamp=x=>Math.max(0,Math.min(x,1)), mix=(a,b,t)=>a+(b-a)*t
  const smooth=x=>clamp(x)**2*(3-2*clamp(x))
  const mod=x=>(x%count+count)%count
  const wrap=x=>mod(x+count/2)-count/2
  const keyIndex=()=>cards.findIndex(c=>c.dataset.key===location.hash.slice(1))
  let pos=Math.max(keyIndex(),0), target=pos, index=-1, grid=0, wantGrid=false
  let hover=-1, drag=null, ignoreClick=false, lastTime=0, frame=0, angle=0, fireTime=3.1
  let dirty=true, render, lastName='', scheduled=false, wakeTimer
  let W=innerWidth,H=innerHeight,pitch, mobile,landscape,rects=[]
  const states=cards.map(()=>({visible:false,scale:0,start:0}))
  const invalidate=()=>{dirty=true;wake()}
  function wake(){
    clearTimeout(wakeTimer)
    if(!scheduled&&!document.hidden&&!document.querySelector('dialog[open]')){
      scheduled=true
      requestAnimationFrame(draw)
    }
  }
  function beep(freq){
    if(!sound||!audio)return
    const osc=audio.createOscillator(),gain=audio.createGain(),now=audio.currentTime
    osc.type='square';osc.frequency.value=freq
    gain.gain.setValueAtTime(.016,now)
    gain.gain.exponentialRampToValueAtTime(.0001,now+.07)
    osc.connect(gain);gain.connect(audio.destination)
    osc.start(now);osc.stop(now+.08)
  }
  $('#sfx').onclick=()=>{
    try {
      audio??=new AudioContext()
      audio.resume();sound=!sound
      $('#sfx').setAttribute('aria-pressed',String(sound));beep(660)
    } catch {$('#sfx').disabled=true;$('#sfx').title='Звук недоступен'}
  }
  function size(){
    lastName='';W=innerWidth;H=innerHeight
    landscape=H<=510&&W>H
    mobile=W<760&&!landscape
    pitch=mobile?Math.min(.57*W,.27*H)+10:.1786*W
    invalidate()
  }
  function select(n){
    if(index===n)return
    if(index>=0)beep(1400)
    index=n
    const el=cards[index]
    $('#current').textContent=String(n+1).padStart(2,'0')
    $('.rule i').style.left=n/(count-1)*100+'%'
    $('#meta').textContent=el.dataset.kind
    $('#open').href=el.getAttribute('href')
    cards.forEach((a,i)=>{
      a.classList.toggle('active',n===i)
      a.tabIndex=wantGrid||i===n?0:-1
    })
    if(work.contains(document.activeElement)&&!wantGrid)el.focus({preventScroll:true})
  }
  function title(moving){
    if(moving&&frame%3!==0)return
    const code=()=>Math.random().toString(36).slice(2,4+Math.round(Math.random()))
    const name=moving?code()+' '+code()+'X':cards[index].querySelector('.tag').lastChild.textContent.trim()
    if(name===lastName)return
    $('#name').textContent=name
    if(!moving)$('#live').textContent=name
    lastName=name
    const fs=mobile?Math.min(.08*W,.056*H,(W*.94-94)/(.56*name.length)):Math.min(.045*W,.076*H)
    $('.selection h2').style.fontSize=fs+'px'
  }
  function rectangle(i,t,intro){
    const st=states[i],el=cards[i],dx=wrap(i-pos)*pitch
    const factor=mobile?1.6:1
    const top=H*(mobile?Math.max(.216,98/H):landscape?.23:Math.max(.217,121/H))
    const bottom=H*((mobile?.60:landscape?.60:H<=680?.62:.659)-.135*smooth((Math.abs(dx/W)*factor-.12)/.27))
    const cols=mobile?2:5,rows=count/cols, gap=mobile?12:Math.max(18,W*.018)
    const rowGap=mobile?28:Math.min(44,H*.065)
    const head=mobile?124:landscape?65:136,foot=mobile?55:landscape?48:82
    const gh=Math.min((H-head-foot-(rows-1)*rowGap)/rows,W*(mobile?.42:.13)/.68)
    const gw=mobile?Math.min(W*.42,Math.max(gh*.95,W*.36)):Math.min(W*.155,Math.max(gh*.68,W*.123))
    const gx=(i%cols-(cols-1)/2)*(gw+gap)
    const gy=(H+head-foot)/2+(Math.floor(i/cols)-(rows-1)/2)*(gh+rowGap)
    const scale=1+st.scale*.015, width=mix(mobile?pitch-10:W*.174,gw,grid)*scale
    const height=Math.max(2,mix(bottom-top,gh,grid)*scale)
    const x=W/2+mix(dx,gx,grid)-width/2, y=mix((bottom+top)/2,gy,grid)-height/2
    const curve=.03*H*(1-grid)
    const lift=x=>curve*smooth((Math.abs(x/W-.5)*factor-.30)/.15)
    const left=lift(x),right=lift(x+width)
    const visible=x+width>=-W*.035&&x<=W*1.035
    if(visible&&!st.visible)st.start=t+(intro?160+Math.abs(dx/W)*650:Math.random()*120)
    st.visible=visible
    const reveal=motion?clamp((t-st.start)/750):1
    const img=el.firstElementChild, aspect=img.naturalWidth/img.naturalHeight||1
    const ratio=width/(height+(left+right)*.5)/aspect
    const zoom=i===9?Math.min(1,.51/Math.min(1,ratio)):i===6?.82:i===2?.90:1
    const u=Math.min(1,ratio)*zoom,v=Math.min(1,1/ratio)*zoom
    const ax=i===9?1:i===5?.26:i===3?.39:.5,ay=i===1?.26:i===2?.52:.5
    const crop=[(1-u)*ax,(1-v)*ay,u,v]
    const fx=grid>.99?0:left
    Object.assign(el.style,{transform:'translate('+x+'px,'+(y-fx)+'px)',width:width+'px',height:(height+fx)+'px',visibility:visible?'visible':'hidden'})
    img.style.objectPosition=(ax*100)+'% '+(ay*100)+'%'
    const tag=el.lastElementChild
    tag.style.transform='rotate('+Math.atan2(left-right,width)+'rad)'
    tag.style.opacity=grid<.02||grid>.98?'1':'0'
    return {x,y,width,height,curve,factor,reveal,light:1+st.scale*.08,crop}
  }
  function draw(t){
    scheduled=false
    if(document.hidden||document.querySelector('dialog[open]'))return
    const dt=Math.min(.06,(t-lastTime)/1000||.016);lastTime=t
    const delta=target-pos
    let changing=dirty||delta!==0||grid!==Number(wantGrid)
    const ease=(a,b,s)=>!motion||Math.abs(a-b)<.00015?b:mix(a,b,1-Math.pow(.88,dt*s))
    pos=ease(pos,target,30)
    grid=ease(grid,Number(wantGrid),60)
    if(!wantGrid)select(mod(Math.round(pos)))
    title(motion&&!wantGrid&&Math.abs(target-pos)*pitch/W>.004)
    states.forEach((s,i)=>{
      const v=Number(i===hover)
      if(s.scale!==v||s.visible&&t<s.start+760)changing=true
      s.scale=ease(s.scale,v,60)
    })
    if(changing){
      rects=cards.map((_,i)=>rectangle(i,t,frame===0))
    }
    if(motion){
      angle+=dt*(40+Math.min(500,Math.abs(delta)*220));fireTime+=dt
      $('#shuffle svg').style.transform='rotate('+angle+'deg)'
    }
    if(render)try{
      render(rects,W,H,fireTime,grid,changing)
      if(!root.classList.contains('gl'))root.classList.add('gl')
    }catch(error){fallback();console.warn(error)}
    dirty=false;frame++
    if(motion){
      if(changing||drag)wake()
      else wakeTimer=setTimeout(wake,28)
    }
  }
  function fallback(){render=null;root.classList.remove('gl');invalidate()}
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fallback()})
  async function init(){
    await Promise.all([document.fonts.ready,...cards.map(c=>c.firstElementChild.decode())])
    try{render=makeGlass(canvas,cards)}catch(error){console.warn(error)}
    if(render)states.forEach(s=>s.visible=false)
    frame=0;invalidate()
  }
  canvas.addEventListener('webglcontextrestored',init)
  const step=n=>{target=Math.round(target)+n;invalidate()}
  $('#back').onclick=()=>step(-1)
  $('#forward').onclick=()=>step(1)
  $('#shuffle').onclick=()=>{beep(220);step(3+Math.floor(Math.random()*4))}
  addEventListener('wheel',e=>{
    if(e.ctrlKey||wantGrid||document.querySelector('dialog[open]'))return
    e.preventDefault()
    const delta=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY
    target+=delta*(e.deltaMode===1?16:e.deltaMode===2?H:1)*.00042*W/pitch*(mobile?2:1)
    invalidate()
  },{passive:false})
  work.addEventListener('dragstart',e=>e.preventDefault())
  work.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0)return
    ignoreClick=false
    if(!wantGrid)drag={id:e.pointerId,x:e.clientX,y:e.clientY,start:target}
  })
  work.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y
    if(!ignoreClick&&Math.abs(dx)<6&&Math.abs(dy)<8)return
    work.setPointerCapture(e.pointerId)
    ignoreClick=true;root.classList.add('dragging')
    target=drag.start-(mobile&&Math.abs(dy)>Math.abs(dx)?dy:dx)*1.1/pitch
    invalidate()
  })
  function end(e){
    if(e.pointerId!==drag?.id)return
    drag=null;root.classList.remove('dragging')
  }
  addEventListener('pointerup',end);addEventListener('pointercancel',end)
  function show(dialog){
    dialog.showModal();dialog.scrollTop=0
    dialog.querySelector('.dismiss').focus({preventScroll:true})
    beep(440)
  }
  function preview(i){
    const el=cards[i], visual=$('.visual'), image=visual.querySelector('img')
    visual.classList.toggle('poster',i===9)
    image.src=el.firstElementChild.src
    image.alt=el.querySelector('.tag').lastChild.textContent.trim()
    $('#detail-title').textContent=image.alt
    $('.story small').textContent=el.dataset.role
    $('.story p').textContent=el.dataset.description
    $('.story a').href=el.href
    $('.blocks').replaceChildren(...Array.from({length:35},()=>{
      const block=document.createElement('i')
      block.style.animationDelay=(300+Math.random()*700)+'ms'
      return block
    }))
    show(detail)
  }
  cards.forEach((a,i)=>{
    a.setAttribute('aria-haspopup','dialog')
    a.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'&&!drag){hover=i;invalidate()}})
    a.addEventListener('pointerleave',()=>{hover=-1;invalidate()})
    a.addEventListener('click',e=>{
      if(e.metaKey||e.ctrlKey||e.shiftKey)return
      e.preventDefault()
      if(!ignoreClick||e.detail===0)preview(i)
    })
  })
  function setGrid(state){
    wantGrid=state
    root.classList.toggle('is-grid',state)
    layout.setAttribute('aria-pressed',String(state))
    layout.querySelector('span').textContent=state?'Лента':'Сетка'
    layout.querySelector('path').setAttribute('d',state?'M0 2H4V14H0ZM6 0H10V16H6ZM12 2H16V14H12Z':'M0 0H7V7H0ZM9 0H16V7H9ZM0 9H7V16H0ZM9 9H16V16H9Z')
    states.forEach((s,i)=>{s.visible=false;cards[i].tabIndex=state||i===index?0:-1})
    invalidate()
  }
  layout.onclick=()=>setGrid(!wantGrid)
  $('.bar .logo').onclick=e=>{e.preventDefault();history.replaceState(null,'',location.pathname);setGrid(false);target=Math.round(target/count)*count;invalidate()}
  addEventListener('keydown',e=>{
    if(document.querySelector('dialog[open]')||e.metaKey||e.altKey||e.ctrlKey)return
    if(e.key==='Escape'&&wantGrid){layout.focus();setGrid(false);return}
    const cols=mobile?2:5
    const n={ArrowLeft:-1,ArrowRight:1,ArrowDown:wantGrid?cols:1,ArrowUp:wantGrid?-cols:-1}[e.key]
    if(!n)return
    e.preventDefault()
    if(wantGrid)cards[mod(Math.max(0,cards.indexOf(document.activeElement))+n)].focus({preventScroll:true})
    else step(n)
  })
  document.querySelectorAll('.panel').forEach(p=>{
    p.querySelector('.dismiss').onclick=()=>p.close()
    p.addEventListener('close',()=>{hover=-1;invalidate()})
  })
  function route(){
    const hash=location.hash.slice(1)
    if(['about','playground','contact'].includes(hash)){
      for(const section of info.querySelectorAll('section'))section.hidden=section.id!==hash
      if(!info.open)show(info)
      info.scrollTop=0
      return
    }
    info.close()
    if(hash==='top'){setGrid(false);target=0}
    else if(keyIndex()>=0)target=keyIndex()
    invalidate()
  }
  info.addEventListener('close',()=>{
    if(['#about','#playground','#contact'].includes(location.hash))history.replaceState(null,'','#'+cards[Math.max(0,index)].dataset.key)
  })
  $('#portrait').onclick=e=>{
    const photo=$('.face')
    photo.hidden=!photo.hidden
    $('.knight').hidden=!photo.hidden
    e.currentTarget.textContent=photo.hidden?'Показать фото':'Показать рыцаря'
    e.currentTarget.nextElementSibling.textContent=photo.hidden?'ASCII-рыцарь':'Сергей'
    e.currentTarget.setAttribute('aria-pressed',String(!photo.hidden))
  }
  $('.face').hidden=true
  new MutationObserver(()=>{motion=!root.classList.contains('motion-off');invalidate()}).observe(root,{attributes:true,attributeFilter:['class']})
  addEventListener('resize',size);addEventListener('hashchange',route)
  addEventListener('pageshow',invalidate);document.addEventListener('visibilitychange',invalidate)
  root.classList.add('ready')
  size();route();init().catch(fallback)
})()
