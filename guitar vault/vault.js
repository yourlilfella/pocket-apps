'use strict';

const $ = selector => document.querySelector(selector);
document.addEventListener('keydown',e=>{ if(e.key==='Tab')document.body.classList.add('keys') });
document.addEventListener('pointerdown',()=>document.body.classList.remove('keys'));

const gate = $('#gate');
const main = $('main');
const shelves = $('#shelves');
const viewer = $('#viewer');
const flip = $('#flip');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

// Match the block capitals printed on the card faces.
const alphabet = {
 A:[14,17,17,31,17,17,17],B:[30,17,17,30,17,17,30],C:[15,16,16,16,16,16,15],
 D:[30,17,17,17,17,17,30],E:[31,16,16,30,16,16,31],F:[31,16,16,30,16,16,16],
 G:[15,16,16,23,17,17,15],H:[17,17,17,31,17,17,17],I:[31,4,4,4,4,4,31],
 J:[7,2,2,2,2,18,12],K:[17,18,20,24,20,18,17],L:[16,16,16,16,16,16,31],
 M:[17,27,21,21,17,17,17],N:[17,25,25,21,19,19,17],O:[14,17,17,17,17,17,14],
 P:[30,17,17,30,16,16,16],Q:[14,17,17,17,21,18,13],R:[30,17,17,30,20,18,17],
 S:[15,16,16,14,1,1,30],T:[31,4,4,4,4,4,4],U:[17,17,17,17,17,17,14],
 V:[17,17,17,17,17,10,4],W:[17,17,17,21,21,21,10],X:[17,17,10,4,10,17,17],
 Y:[17,17,10,4,4,4,4],Z:[31,1,2,4,8,16,31],
 0:[14,17,19,21,25,17,14],1:[4,12,4,4,4,4,14],2:[14,17,1,2,4,8,31],
 3:[30,1,1,14,1,1,30],4:[2,6,10,18,31,2,2],5:[31,16,16,30,1,1,30],
 6:[14,16,16,30,17,17,14],7:[31,1,2,4,8,8,8],8:[14,17,17,14,17,17,14],
 9:[14,17,17,15,1,1,14], '#':[10,31,10,10,31,10,0], '-':[0,0,0,31,0,0,0]
};
function lettering(word,scale=1,bold=0,gap=1) {
  let x=0, path='';
  for (const c of word) {
    if (c===' ') { x+=3+gap; continue }
    alphabet[c].forEach((mask,y)=>{
      for(let j=0;j<5;j++) if(mask & (16>>j)){
        path+='M'+(x+j)*scale+' '+y*scale+'h'+(scale+bold)+'v'+scale+'h-'+(scale+bold)+'z';
      }
    });
    x+=5+gap;
  }
  return {path,width:(x-gap)*scale+bold};
}
function label(string,target){
  const {path,width}=lettering(string,4,1,2);
  $(target).innerHTML='<svg aria-hidden="true" viewBox="0 0 '+width+' 28" shape-rendering="crispEdges"><path d="'+path+'"/></svg>';
}
function logo(){
  const face=(word,y,scale,gap)=>{
    const {width,path}=lettering(word,scale,2,gap);
    return '<g transform="translate('+Math.round((200-width)/2)+' '+y+')">'+
      '<path d="'+path+'" transform="translate(0 5)" stroke="#0e0809" stroke-width="3"/>'+
      '<path d="'+path+'" transform="translate(0 3)" fill="#885642"/>'+
      '<path d="'+path+'" fill="url(#bone)"/></g>';
  };
  $('.logo').innerHTML=`<svg viewBox="0 0 200 103" shape-rendering="crispEdges">
    <defs><linearGradient id="bone" x2="0" y2="1">
      <stop stop-color="#fffdf1"/><stop offset=".48" stop-color="#fff0d6"/>
      <stop offset=".49" stop-color="#f8dcb7"/><stop offset=".95" stop-color="#e7bc96"/>
    </linearGradient></defs>
    <path fill="#c69170" d="M44 7h43v1H44zM113 7h43v1h-43zM39 7l3 -2 3 2-3 2zM155 7l3 -2 3 2-3 2z"/>
    <path fill="#ffe3b4" d="M99 0h2v4h2v2h4v2h-4v2h-2v4h-2v-4h-2V8h-4V6h4V4h2z"/>
    ${face('GUITAR',21,5,2)}
    ${face('VAULT',64,5,2)}
    <path fill="#e8b689" d="M1 80l6-6 6 6-6 6zm186 0 6-6 6 6-6 6z"/>
  </svg>`;
}
logo();
label('ENTER THE VAULT','#enterText');
label('GUITAR VAULT','.wordmark');

let selection='All', cards=collection, columns=0, active=0, opener;
const art=(card,side)=>'cards/GV-'+card.id+'/'+side+'.png';
const title=card=>(card.frontLines?.join(', ') || card.maker+' '+card.model)+', '+card.finish;
function layout(force=false) {
  const count=Number(getComputedStyle(shelves).getPropertyValue('--cols'));
  if(!force && count===columns) return;
  columns=count;
  const rows=document.createDocumentFragment();
  let display;
  cards.forEach((card,index)=>{
    if(index%columns===0) {
      const row=document.createElement('div');
      row.className='row';
      display=document.createElement('div');
      display.className='display';
      row.append(display);
      rows.append(row);
    }
    const slot=document.createElement('div');
    slot.className='slot';
    const button=document.createElement('button');
    button.dataset.id=card.id;
    button.setAttribute('aria-label','View #'+card.id+', '+title(card));
    const img=new Image();
    img.alt='';
    img.src=art(card,'front');
    img.draggable=false;
    button.append(img);
    button.addEventListener('click',()=>inspect(index,button));
    slot.append(button);
    display.append(slot);
  });
  shelves.replaceChildren(rows);
}

for (const status of ['All','In Collection','For Sale','Sold']) {
  const matches=status==='All'? collection:collection.filter(c=>c.status===status);
  if (!matches.length) continue;
  const button=document.createElement('button');
  const total=document.createElement('span');
  total.textContent=matches.length;
  button.append(status+' ',total);
  button.setAttribute('aria-pressed',status===selection);
  button.addEventListener('click',()=>{
    if(selection===status)return;
    selection=status;
    cards=matches;
    for (const b of $('#filters').children) b.setAttribute('aria-pressed',b===button);
    layout(true);
  });
  $('#filters').append(button);
}
layout();
window.addEventListener('resize',()=>layout());

function enter() {
  if(gate.inert)return;
  main.inert=false;
  gate.inert=true;
  document.body.classList.add('opening');
  window.setTimeout(()=>{
    gate.hidden=true;
    document.body.classList.remove('opening','locked');
    $('#exit').focus({preventScroll:true});
  },reducedMotion.matches?440:1050);
}
$('#enter').addEventListener('click',enter);
$('#exit').addEventListener('click',()=>{
  window.scrollTo(0,0);
  gate.hidden=false;
  gate.inert=false;
  main.inert=true;
  document.body.classList.add('locked');
  $('#filters button').click();
  $('#enter').focus({preventScroll:true});
});

// A brief band-pass sweep of quiet noise, like the edge of a paper card.
let audio, paper;
function rustle() {
  const Context=window.AudioContext || window.webkitAudioContext;
  if(!Context)return;
  try {
    if(!audio){
      audio=new Context();
      paper=audio.createBuffer(1,Math.floor(audio.sampleRate*.19),audio.sampleRate);
      const data=paper.getChannelData(0);
      for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
    }
    if(audio.state!=='running')audio.resume().catch(()=>{});
    const now=audio.currentTime, noise=audio.createBufferSource();
    noise.buffer=paper;
    const filter=audio.createBiquadFilter(), gain=audio.createGain();
    filter.type='bandpass';
    filter.frequency.setValueAtTime(4200,now);
    filter.frequency.exponentialRampToValueAtTime(750,now+.17);
    gain.gain.setValueAtTime(0,now);
    gain.gain.linearRampToValueAtTime(.11,now+.024);
    gain.gain.linearRampToValueAtTime(.043,now+.08);
    gain.gain.linearRampToValueAtTime(.095,now+.105);
    gain.gain.exponentialRampToValueAtTime(.0001,now+.185);
    noise.connect(filter).connect(gain).connect(audio.destination);
    noise.start();
  } catch { /* The flip still works if audio is unavailable. */ }
}
function face(reverse) {
  const c=cards[active];
  const info=reverse ? [c.status,...c.specs.map(row=>row.join(' ')),...c.note].join('. ') : c.layout+', '+c.tier;
  flip.setAttribute('aria-pressed',reverse);
  flip.setAttribute('aria-label',title(c)+'. '+info+'. '+(reverse?'Show front':'Show details'));
  $('#hint').textContent=reverse?'Tap to see the front':'Tap to flip';
}
function show(index) {
  rustle();
  active=(index+cards.length)%cards.length;
  const c=cards[active];
  $('#faces').classList.add('reset');
  face(false);
  $('#front').src=art(c,'front');
  $('#back').src=art(c,'back');
  $('#position').textContent=String(active+1).padStart(2,'0')+' / '+String(cards.length).padStart(2,'0');
  $('#prev').hidden=$('#next').hidden=cards.length===1;
  void $('#faces').offsetWidth;
  $('#faces').classList.remove('reset');
}
function inspect(index,button){
  opener=button;
  viewer.showModal();
  show(index);
  flip.focus({preventScroll:true});
}
$('#close').onclick=()=>viewer.close();
viewer.addEventListener('click',e=>{if(e.target===viewer)viewer.close()});
viewer.addEventListener('close',()=>{
  rustle();
  const source=opener.isConnected ? opener : shelves.querySelector('[data-id="'+opener.dataset.id+'"]');
  source?.focus({preventScroll:true});
});
$('#prev').onclick=()=>show(active-1);
$('#next').onclick=()=>show(active+1);
viewer.addEventListener('keydown',e=>{
  if(cards.length>1 && (e.key==='ArrowLeft'||e.key==='ArrowRight')){
    e.preventDefault();
    show(active+(e.key==='ArrowLeft'?-1:1));
  }
});
let start=null, swiped=false;
flip.addEventListener('pointerdown',e=>{
  if(!e.isPrimary)return;
  start={x:e.clientX,y:e.clientY};
  swiped=false;
  if(flip.hasPointerCapture(e.pointerId) || e.buttons)flip.setPointerCapture(e.pointerId);
});
flip.addEventListener('pointercancel',()=>{start=null});
flip.addEventListener('pointerup',e=>{
  if(!start || !e.isPrimary)return;
  const dx=e.clientX-start.x,dy=e.clientY-start.y;
  start=null;
  if(Math.abs(dx)>42 && Math.abs(dx)>Math.abs(dy)*1.4){
    swiped=true;
    if(cards.length>1)show(active+(dx<0?1:-1));
  }
});
flip.addEventListener('click',e=>{
  if(swiped && e.detail>0){swiped=false;return}
  face(flip.getAttribute('aria-pressed')!=='true');
  rustle();
});
