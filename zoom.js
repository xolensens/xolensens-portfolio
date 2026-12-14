(() => {
  const links=[...document.querySelectorAll('.case-gallery a,.wide a,.game-icon')]
  const dialog=document.querySelector('.zoom'), img=dialog.querySelector('img')
  let selected=0
  function move(i){
    selected=(i+links.length)%links.length
    const a=links[selected]
    img.src=a.href
    img.alt=a.querySelector('img').alt
    dialog.querySelector('span').textContent=(selected+1)+' из '+links.length
    dialog.querySelector('div').hidden=links.length<=1
  }
  links.forEach((a,i)=>a.onclick=e=>{
    if(e.ctrlKey||e.shiftKey||e.metaKey)return
    e.preventDefault()
    move(i)
    dialog.showModal()
  })
  document.querySelector('#prev').onclick=()=>move(selected-1)
  document.querySelector('#next').onclick=()=>move(selected+1)
  dialog.onkeydown=e=>{
    if(e.key==='ArrowRight')move(selected+1)
    if(e.key==='ArrowLeft')move(selected-1)
  }
})()
