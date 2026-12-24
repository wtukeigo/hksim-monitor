import {aggregate,delta,dist,drawDetector,fmt,histogram,inWindow,time,trackColor,particleName,particleLabel,familyFocus} from './view.js'
const {t:tr,say}=I18N
const $=id=>document.getElementById(id)
// The page policy blocks style attributes, so markup carries data-style and it is applied from here.
const html=(id,v)=>{
  $(id).innerHTML=v
  for(const e of $(id).querySelectorAll('[data-style]'))e.style.cssText=e.dataset.style
}
const txt=(id,v)=>$(id).textContent=v
const esc=x=>String(x??'—').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const formula=text=>esc(text).replace(/ν(̅?)(ₑ|μ|τ)/gu,(_,bar,flavor)=>
  (bar?'<span class="anti">ν</span>':'ν')+'<sub>'+(flavor==='ₑ'?'e':flavor)+'</sub>')
const reactionHTML=info=>formula(particleLabel(info))
const opt=(id,label)=>`<option value="${esc(id)}">${esc(label)}</option>`
const pair=(k,v)=>`<div class="pair"><span>${esc(k)}</span><span>${esc(v)}</span></div>`
const card=(act,id,title,body,on=false)=>`<button class="card ${on?'on':''}" data-act="${act}" data-id="${esc(id)}">${title}<small>${body}</small></button>`
const empty=label=>`<p>${label}</p>`
const s={mode:innerWidth>=1230?'both':'2',three:false,layer:'ID',series:'digits',tab:'pmt',
  yaw:.94,pitch:.39,zoom:1,truth:true,range:null,selected:null,points:new Map(),layers:new Map()}
// Optional screens register themselves here.
const extra={}
let meta,model,picks=[],toTime,reading=0,drag=null,brush=null,raf=0
const fits=new Map()
const getFits=()=>fits.get(s.e.entry)||[]
function error(err){txt('notice',(err?.message??err)+'　×');$('notice').hidden=false}
$('notice').onclick=()=>$('notice').hidden=true
async function api(url,payload=null) {
  if(window.hkRead)return window.hkRead(url)
  const headers=meta?{'X-HK-Session':meta.session}:{}
  if(payload)headers['Content-Type']='application/json'
  const r=await fetch('/api/'+url,{headers,method:payload?'POST':'GET',body:payload?JSON.stringify(payload):null})
  const obj=await r.json()
  if(!r.ok)throw new Error(say(obj.error))
  return obj
}
// build() returns [title, body, ready]. It runs again when the language changes.
let dialog=null
function modal(build) {
  dialog=build
  const [title,body,ready]=build()
  txt('title',title);html('body',body);ready?.()
  if(!$('modal').open)$('modal').showModal()
}
$('close').onclick=()=>$('modal').close()
$('modal').onclose=()=>dialog=null
const chapters=['kinds','observe','rings','tracks','time','vertex','save','root','further']
$('help').onclick=()=>modal(()=>[tr('guide'),chapters.map(k=>'<h4>'+esc(tr('help.'+k+'.title'))+'</h4>'+
  tr('help.'+k+'.body').split('\n\n').map(v=>empty(esc(v))).join('')).join('')])
const screens=window.webkit?.messageHandlers?.switchScreen
function exampleMenu(){
  const choices=meta.samples||meta.labels.map(title=>({group:'Demo',title,caption:''}))
  modal(()=>{
    let last=''
    const rows=choices.map(({group,title,caption},i)=>{
      const heading=say(group)===last?'':'<h4>'+esc(say(group))+'</h4>'
      last=say(group)
      return heading+card('example',i,'<span>'+String(i+1).padStart(2,'0')+'</span> '+esc(say(title)),esc(say(caption)),i===s.index)
    })
    return [tr('chooseSample'),kindNote()+'<div id="examples">'+rows.join('')+'</div>',()=>{
      $('examples').onclick=e=>{
        const btn=e.target.closest('[data-act="example"]')
        if(btn){$('modal').close();extra.showViewer?.();load(Number(btn.dataset.id))}
      }
    }]
  })
}
const kindNote=()=>meta.kind?empty('<b>'+esc(tr('kind.'+meta.kind))+'</b>　'+esc(tr('kind.'+meta.kind+'Note'))):''
$('samples').onclick=()=>{
  if(meta.samples)return exampleMenu()
  if(screens)return screens.postMessage('samples')
  if(extra.busy?.())return
  modal(()=>[tr('chooseSample'),empty(tr('backToDemoNote'))+'<button class="primary" id="demoSample">'+tr('backToDemo')+'</button>',()=>{
    $('demoSample').onclick=async()=>{
      try{await api('open',{action:'demo'});location.reload()}
      catch(err){$('modal').close();error(err)}
    }
  }])
}
$('returnViewer').onclick=()=>screens.postMessage('viewer')
$('open').onclick=async()=>{
  if(window.hkRead)return screens?.postMessage('files')
  if(extra.busy?.())return
  try{showFiles(await api('catalog'))}catch(err){error(err)}
}
function fileBody(catalog){
  const list=catalog.files.map(f=>card('select',f.id,esc(f.name),fmt(f.bytes/1048576)+' MiB'+(f.selected?'　'+tr('shown'):''),f.selected)).join('')
  let pick=tr('chooseFile'),note=empty(tr('fileNote'))
  return '<div id="picker"><div class="pickActions"><button data-act="file">'+pick+'</button><button data-act="folder">'+tr('chooseFolder')+'</button></div>'+
    note+(list?'<h4>'+esc(tr('fileCount',{folder:catalog.folder,n:catalog.files.length}))+'</h4><div class="fileList">'+list+'</div>':'')+
    '<div class="row"><button data-act="demo">'+tr('backToDemo')+'</button><span id="opening" role="status"></span></div>'+
    '<p id="testResult" role="status"></p><p id="openError" class="hot"></p>'+
    (fits.size?'<p class="hot">'+tr('fitsReset')+'</p>':'')+'</div>'
}
function showFiles(catalog){
  modal(()=>[tr('openFile'),fileBody(catalog),()=>{
    $('picker').onclick=async e=>{
      const b=e.target.closest('button')
      if(!b||b.disabled)return
      const {act,id}=b.dataset
      const buttons=$('modal').querySelectorAll('button')
      buttons.forEach(btn=>btn.disabled=true)
      $('modal').oncancel=ev=>ev.preventDefault()
      txt('openError','');txt('testResult','')
      txt('opening',tr(act==='file'||act==='folder'?'choosing':'loading'))
      try{
        const result=await api('open',{action:act,id})
        if(result.opened){location.reload();return}
        if(result.files)showFiles(result)
      }catch(err){txt('openError',err.message)}
      finally{
        $('modal').oncancel=null
        buttons.forEach(btn=>btn.disabled=false)
        txt('opening','')
      }
    }
  }])
}
$('source').onclick=$('status').onclick=()=>{
  if(!s.e)return
  modal(()=>[tr('inputStatus'),kindNote()+pair(tr('input'),inputName())+pair(tr('entries'),meta.count)+pair(tr('pmts'),s.points.size)+
    pair(tr('basis'),tr(s.e.origin?'commonNs':'gateLocal'))+pair('offset [ns]',meta.offset)+
    pair(tr('coords'), (meta.frame||'')+' '+tr('zAxis'))+pair(tr('boundary'),tr(s.geo.boundary?'yes':'unknown'))+
    empty(esc(say(meta.profile)))+s.e.warnings.map(w=>empty(esc(say(w)))).join('')+
    s.e.gates.map(g=>pair(g.id+' / '+say(g.type),'Header '+g.date+' · Info '+(g.info?.join(', ')??'—'))).join('')+
    empty(tr('digitNote'))])
}
function setTab(id){
  s.tab=id
  for(const b of $('tabs').children){
    b.classList.toggle('on',b.dataset.tab===id)
    $(b.dataset.tab).hidden=b.dataset.tab!==id
  }
  inspect()
}
$('tabs').onclick=e=>{if(e.target.dataset.tab)setTab(e.target.dataset.tab)}
const hitsFor=(gate,series=s.series)=>s.e[series].filter(h=>h[1]===gate||(gate===s.layer+':*'&&h[1].startsWith(s.layer+':')))
const current=h=>s.pair||s.gate===h[1]||s.gate===s.layer+':*'
const gatesFor=layer=>s.e.gates.filter(g=>g.id.split(':')[0]===layer)
function domain(hits,span) {
  let lo=Infinity,hi=-Infinity
  for(const h of hits){lo=Math.min(lo,time(h));hi=Math.max(hi,time(h))}
  if(!hits.length)return span||[0,1]
  const pad=Math.max(1,(hi-lo)*.03)
  return [Math.floor(Math.min(span?.[0]??Infinity,lo-pad)),Math.ceil(Math.max(span?.[1]??-Infinity,hi+pad))]
}
function selectGate(id,candidate=null,pair=false) {
  const g=s.e.gates.find(g=>g.id===id)||(id===s.layer+':*'&&s.e.origin?{id}:null)
  if(!g)return
  s.layer=id.split(':')[0];s.pair=pair
  s.gate=id;s.candidate=candidate;s.zoomTime=null
  s.hits=pair?s.e[s.series].filter(h=>/^(ID|OD):/.test(h[0])):hitsFor(id)
  s.bounds=domain(s.hits,pair?null:g.span)
  s.win=[...s.bounds]
  if(candidate){
    const sample=s.hits[0]
    if(candidate.basis==='common_ns'&&!s.e.origin){
      error(tr('noCommonOrigin'))
    }else if(candidate.basis==='raw_ns'&&s.e.origin&&!sample){
      error(tr('noHitHere'))
    }else{
      const shift=candidate.basis==='raw_ns'&&s.e.origin?time(sample)-sample[2]:0
      s.win=candidate.window.map(x=>x+shift)
      s.bounds=[Math.min(s.bounds[0],s.win[0]),Math.max(s.bounds[1],s.win[1])]
    }
  }
  if(!s.points.has(s.selected)||!s.selected.startsWith(s.layer+':')){
    const first=s.hits.reduce((a,b)=>!a||b[3]>a[3]?b:a,null)
    s.selected=first?.[0]??s.layers.get(s.layer)[0][0]
  }
  html('refGate',gatesFor(s.layer).map(x=>opt(x.id,x.id)).join(''))
  resetReference()
  renderLeft();syncWindow();draw()
}
function resetReference(){
  s.refHits=hitsFor($('refGate').value)
  s.refWin=domain(s.refHits,s.e.gates.find(g=>g.id===$('refGate').value)?.span)
  if(s.candidate&&s.gate===$('refGate').value&&s.win[0]>s.refWin[0])s.refWin[1]=s.win[0]
  $('refLo').value=s.refWin[0];$('refHi').value=s.refWin[1]
}
function renderLeft(){
  const all=s.layer+':*'
  const overview=gatesFor(s.layer).length>1?
    (s.e.origin?card('gate',all,tr('allGates'),tr('allGatesNote'),s.gate===all):empty(tr('noCommonOrigin'))):''
  html('gates',gatesFor(s.layer).map(g=>{
    const list=hitsFor(g.id),q=list.reduce((v,h)=>v+(h[3]??0),0)
    return card('gate',g.id,`<b>${g.id}</b>　${esc(say(g.type))}`,`${fmt(g.time)} ns<br>${list.length} hits${s.series!=='photons'?' · '+fmt(q)+' p.e.':''}`,g.id===s.gate)
  }).join('')+overview)
  if(s.pair)html('gates',empty(tr('pairGates')))
  html('signals',s.e.diagnosis.map(d=>{
    const t=s.e.tracks.find(t=>t.id===d.tid)
    const counts=Object.entries(d.contributions||{}).map(([gate,n])=>gate+' · '+n+' digit').join('<br>')
    return card('signal',d.tid,'Michel '+particleName(t.pdg)+'　#'+d.tid,fmt(t.time)+' ns · '+fmt(t.E)+' MeV'+
      (counts?'<br>'+tr('sharedParent')+'<br>'+counts:'')+(extra.verdict?.(d)??''))
  }).join('')||empty(tr(s.e.truthComplete?'noSignal':'noTruth')))
  extra.renderCandidates?.()
}
function updateFit(){
  s.v=s.vertices[Number($('vtx').value)]||null
  s.fit=getFits()[Number($('fit').value)]||null
  txt('truthPos',s.v?s.v.pos.map(fmt).join(', ')+' cm · '+fmt(s.v.time)+' ns'+(s.v.raw_time!=null?tr('vtx.raw',{t:fmt(s.v.raw_time)}):''):tr('vtx.none'))
  let body=s.fit?empty(s.fit.pos.map(fmt).join(', ')+' cm · '+fmt(s.fit.time)+' ns'):''
  if(s.fit&&s.v){
    body+=pair('Δx, Δy, Δz',delta(s.fit.pos,s.v.pos).map(fmt).join(', '))+pair('|Δr|',fmt(dist(s.fit.pos,s.v.pos))+' cm')
  }
  html('delta',body)
}
function fitList(index=-1){
  html('fit',opt(-1,tr('vtx.choose'))+getFits().map((f,j)=>opt(j,f.id+' · '+f.candidate)).join(''))
  $('fit').value=index
  updateFit()
}
function inspect(){
  if(!s.e||(s.tab==='pmt'&&!s.selected))return
  if(s.tab==='pmt'){
    const p=s.points.get(s.selected), hits=s.e[s.series].filter(h=>h[0]===s.selected)
    if(s.e.origin)hits.sort((a,b)=>time(a)-time(b))
    html('pmt',`<h4>${tr('selectedPMT')}</h4><div class="big">${esc(p[0])}</div>`+
      pair('XYZ [cm]',p.slice(1,4).map(fmt).join(' / '))+pair(tr('place'),tr('place.'+p[4]))+
      (p.length>5?pair(tr('mpmt'),p[5]+' / '+p[6])+pair(tr('facing'),p.slice(7).map(fmt).join(', ')):'')+
      '<hr><h4>'+tr('eachHit',{n:hits.length})+'</h4>'+
      '<table><thead><tr><th>'+tr('gate')+'</th><th>'+tr('rawNs')+'</th><th>'+tr('commonNs')+'</th><th>p.e.</th></tr></thead><tbody>'+
      hits.map(h=>`<tr class="${current(h)&&inWindow(time(h),s.win)?'accent':'dim'}"><td>${h[1]}</td><td>${fmt(h[2])}</td><td>${fmt(h[4])}</td><td>${fmt(h[3])}</td></tr>`).join('')+
      '</tbody></table>'+empty(tr('pmtNote'))+
      (hits.length?pair(tr('parentIds'),hits.map(h=>h[5]??'—').join(' / ')):empty(tr('noHitHere')))+
      '<hr><h4>'+tr('aggregate')+'</h4>'+pair(tr('metric.n'),s.agg?.map.get(p[0])?.count??0)+pair($('metric').selectedOptions[0].text,fmt(s.agg?.map.get(p[0])?.value)))
  }
  if(s.tab==='particle'){
    const focus=s.focus
    const rank=t=>{
      if(t.flag)return 4
      if(focus){
        if(t.id===focus.lead)return -3
        if(t.id===focus.id)return -2
        if(focus.children?.includes(t.id))return -1
      }
      return t===s.mainTrack?0:t.parent===0?1:s.e.signals.includes(t.id)?2:3
    }
    const ordered=s.e.tracks.map((t,i)=>({t,i})).sort((a,b)=>rank(a.t)-rank(b.t))
    const start=s.trackPage*80
    const pages=Math.ceil(ordered.length/80)
    const paging=pages>1?`<div class="row"><button id="trackPrev" ${start?'':'disabled'}>‹</button>${tr('page',{n:s.trackPage+1,all:pages})}<button id="trackNext" ${s.trackPage+1===pages?'disabled':''}>›</button></div>`:''
    const shown=ordered.slice(start,start+80)
    html('particle',paging+empty(reactionHTML(s.e.particles))+empty(tr('particleNote'))+shown.map(({t,i})=>{
      const role=tr('role.'+(t.flag===-1?'incoming':t.flag===-2?'target':t.parent===0?'primary':t.parent>0?'secondary':'unknown'))
      const path=!t.flag&&s.e.light?.[t.id]
      const details=path?pair(tr('seenPhotons'),path.count)+
        (t.stop?pair(tr('toEnd'),tr('straight',{n:fmt(dist(path.points.at(-1),t.stop))})):''):
        t.stepLight?empty(tr('assumedLight')):t.flag?'':empty(tr('unknownLight'))
      const expanded=focus?rank(t)<=-2:t===s.mainTrack||s.e.signals.includes(t.id)
      const relation=focus?.family&&rank(t)<0?tr(t.id===focus.parent?'role.parent':'role.daughter'):role
      return `<details ${expanded?'open':''}><summary><b>${particleName(t.pdg)}　#${t.id}</b>　${relation}</summary>`+
        (canFocus(t)?`<button class="zoomTrack" data-index="${i}">${tr('zoomThis')}</button>`:'')+details+
        pair(tr('pdgParent'),t.pdg+' / '+t.parent)+pair(tr('process'),say(t.process))+pair(tr('gate'),t.gate)+
        (t.E==null?'':pair(tr('energies'),fmt(t.E)+' / '+fmt(t.E-t.m))+pair('p [MeV/c]',fmt(t.p)))+
        pair(tr('created'),fmt(t.time))+pair(tr('start'),t.start.map(fmt).join(', '))+pair(tr('stop'),t.stop?.map(fmt).join(', '))+
        (t.direction?pair(tr('direction'),t.direction.map(fmt).join(', ')):'')+'</details><hr>'
    }).join('')+(s.e.tracks.length?'':empty(tr('noTracks'))))
    $('particle').querySelectorAll('summary').forEach((el,j)=>el.style.color=trackColor(shown[j].t.pdg))
  }
}
function syncWindow(){
  $('lo').value=s.win[0];$('hi').value=s.win[1]
  txt('basis',tr(s.e.origin?'commonNs':'rawNs'))
  $('zoom').disabled=!!s.zoomTime
}
function draw(){
  if(!s.hits||$('viewer').hidden)return
  const spatial=s.pair&&!s.e.origin
  $('spatialNote').hidden=!spatial
  for(const b of $('layer').children){
    const on=b.dataset.layer===(s.pair?'pair':s.layer)
    b.classList.toggle('on',on)
    b.setAttribute('aria-pressed',on)
  }
  const compare=s.mode==='compare',ref=$('correction').value==='truth'?s.v:s.fit
  $('compareControls').hidden=$('projection').hidden=!compare
  const rings=s.mode==='rings'
  $('ringControls').hidden=!rings
  $('modes').querySelector('[data-mode=compare]').disabled=!s.e.origin||s.pair
  $('modes').querySelector('[data-mode=rings]').disabled=!!s.pair
  $('modes').querySelector('[data-mode=both]').disabled=!!s.pair
  for(const b of $('modes').children)b.classList.toggle('on',b.dataset.mode===s.mode)
  for(const o of $('metric').options){
    o.disabled=(spatial&&!['q','n'].includes(o.value))||(o.value==='q'&&s.series==='photons')||(['dt','res'].includes(o.value)&&
      (!s.e.origin||!Number.isFinite(ref?.time)||(o.value==='res'&&!($('speed').valueAsNumber>0))))
  }
  if($('metric').selectedOptions[0].disabled){
    $('metric').value='n'
    error(tr('metricSwitched'))
  }
  const metric=$('metric').value
  const calc=(h,w)=>aggregate(h,w,metric,s.points,ref,$('speed').valueAsNumber)
  const agg=s.agg=calc(s.hits,s.win)
  const pane=(three,ag=agg,label=tr(three?'pane.3d':'pane.2d'))=>({three,agg:ag,layer:s.layer,label})
  const panes=compare?[pane(s.three,calc(s.refHits,s.refWin),tr('pane.ref',{gate:$('refGate').value})),pane(s.three,agg,tr('pane.sel',{gate:s.gate}))]:
    s.mode==='both'?[pane(false),pane(true)]:[pane(s.mode==='3')]
  if(rings){
    // Another example on the same color scale. Its own true vertex is the time reference.
    const other=s.other.e,gate=other.gates.find(g=>g.id.startsWith(s.layer+':'))
    const hits=other[s.series].filter(h=>h[1]===gate?.id)
    const title=j=>say(meta.samples[j].title)
    panes.length=0
    panes.push(pane(false,agg,'A  ·  '+title(s.index)),
      pane(false,aggregate(hits,domain(hits,gate?.span),metric,s.points,other.vertices[0],$('speed').valueAsNumber),'B  ·  '+title(s.other.index)))
  }
  if(s.pair){
    // PMT keys include the layer. Reuse the common aggregate and scale in both panes.
    panes.length=0
    for(const layer of ['ID','OD']){
      const ag={...agg,n:0}
      for(const [id,v] of agg.map)if(id.startsWith(layer+':'))ag.n+=v.count
      panes.push({layer,agg:ag,three:s.mode==='3',label:layer+'  ·  '+ag.n.toLocaleString()+' hits'})
    }
  }
  const showTracks=s.truth&&panes.some(p=>p.three)
  $('trackKey').hidden=!showTracks
  const pdgs=[...new Set((s.focus?.family?[s.focus]:s.families).map(v=>v.pdg))]
  html('decayKey',pdgs.length?tr('decayPoint')+' '+pdgs.map(p=>'<span data-style="color:'+trackColor(p)+'">● '+esc(particleName(p))+'</span>').join(' '):'')
  $('family').hidden=!s.truth||!s.families.length||!!s.focus?.family
  $('familyBar').hidden=!s.focus?.family
  $('focusTrack').hidden=!s.truth||(!s.mainTrack&&!s.focus)
  txt('focusTrack',tr(s.focus?'wholeView':'zoomTrack'))
  const track=s.focus||s.mainTrack
  txt('trackName',s.focus?.family?tr('decayCenter'):track?particleName(track.pdg)+'  #'+track.id:'')
  if(track)$('trackName').style.color=trackColor(track.pdg)
  let lo=Math.min(...panes.map(p=>p.agg.min)),hi=Math.max(...panes.map(p=>p.agg.max))
  if(!Number.isFinite(lo)){lo=0;hi=1}
  if(metric==='q'||metric==='n')lo=Math.min(0,lo)
  const range=s.range||[lo,hi===lo?lo+1:hi]
  s.scale=range;txt('min',fmt(range[0]));txt('max',fmt(range[1]))
  txt('unit',({q:'ΣQ · p.e.',n:'Hits',t:tr('unit.t'),dt:'Δt · ns',res:tr('unit.res')})[metric])
  txt('clip',tr(s.range?'fixed':'auto'))
  txt('summary',s.pair?panes.map(p=>p.layer+' '+p.agg.n).join(' / ')+' hits':tr('pmtHits',{pmts:agg.active.toLocaleString(),hits:agg.n.toLocaleString()}))
  picks=drawDetector($('detector'),s,panes,range)
  toTime=spatial?null:histogram($('hist'),s.hits,s.bounds,s.win,s.zoomTime,s.pair?s.e.gates.filter(g=>/^(ID|OD):/.test(g.id)):s.gate.endsWith(':*')?gatesFor(s.layer):s.e.gates.filter(g=>g.id===s.gate),
    s.truth&&s.e.origin?s.e.tracks.filter(t=>s.e.signals.includes(t.id)).map(t=>t.time):[])
  const correction=['dt','res'].includes(metric)?' · '+(ref===s.v?tr('truthRef'):ref.id)+' t₀ '+fmt(ref.time)+' ns · '+$('speed').value+' cm/ns':''
  txt('status',(s.e.warnings.length?'⚠ '+say(s.e.warnings[0]):'● '+tr(s.e.origin?'commonOrigin':'unknownOrigin'))+correction)
  $('status').className=s.e.warnings.length?'hot':''
  if(!drag&&s.tab==='pmt')inspect()
}
function requestDraw(){if(!raf)raf=requestAnimationFrame(()=>{raf=0;draw()})}
function setGeometry(key,geo){
  s.geo=geo
  s.geometryKey=key
  s.points.clear()
  s.layers.clear()
  for(const p of s.geo.pmts){
    s.points.set(p[0],p)
    const layer=p[0].split(':')[0]
    if(!s.layers.has(layer))s.layers.set(layer,[])
    s.layers.get(layer).push(p)
  }
}
// Language-dependent text of the current event. Never touches the selection or the camera.
function describe(){
  const event=s.e,info=meta.samples?.[s.index]
  if(info){
    $('example').hidden=false
    html('example','<h4>'+esc(say(info.group))+'</h4><b>'+esc(say(info.title))+'</b>'+empty(esc(say(info.caption)))+
      (info.schematic?'<h4>'+tr('canSee')+'</h4>':'')+empty(esc(say(info.note)))+
      (info.schematic?'<h4>'+tr('schematic')+'</h4>'+empty(esc(say(info.schematic))):''))
  }
  const chosen=$('familyList').value
  html('familyList',s.families.map((v,j)=>opt(j,
    (v.generated?tr('generated'):('#'+v.parent+'  '))+particleName(v.pdg)+' → '+
    v.children.map(id=>particleName(s.tracks.get(id).pdg)).join(' + '))).join(''))
  if(chosen)$('familyList').value=chosen
  const name=info?.schematic?tr(event.tracks.length?'imitates':'noSource',{list:event.tracks.map(t=>particleName(t.pdg)).join(' + ')}):particleLabel(event.particles)
  html('reaction',info&&!info.schematic?formula(say(info.title)):formula(name))
  $('reaction').title=tr('reactionHint',{label:name})
  txt('eventName',info?(s.index+1)+' / '+meta.count:'Run '+event.run+'  /  Event '+event.event)
  txt('case',info?say(info.schematic?info.title:info.group):meta.labels[s.index]||'')
  const layers=new Set(event.gates.map(g=>g.id.split(':')[0]))
  txt('layerHint',layers.has('ID')&&layers.has('OD')?'':tr(layers.has('ID')?'layer.noOD':'layer.noID'))
  fitList(Number($('fit').value||-1))
}
function showInput(){
  txt('source',inputName())
  $('kind').hidden=!meta.kind
  if(meta.kind){
    txt('kind',tr('kind.'+meta.kind))
    $('kind').title=tr('kind.'+meta.kind+'Note')
  }
  if(meta.samples)html('ringOther',meta.samples.map((v,j)=>(v.geometry||'')===(meta.samples[s.index??0].geometry||'')?opt(j,say(v.title)):'').join(''))
  if(s.other)$('ringOther').value=s.other.index
}
const inputName=()=>say(meta.current)||(meta.samples?tr('samples'):meta.source)
I18N.onChange(()=>{
  if(!s.e)return
  showInput();describe();renderLeft();syncWindow();inspect();draw()
  if(dialog)modal(dialog)
})
async function loadOther(i){
  try{s.other={index:i,e:await api('event/'+i)}}
  catch(err){error(err);return false}
  $('ringOther').value=i
  return true
}
$('ringOther').onchange=async e=>{if(await loadOther(Number(e.target.value)))draw()}
async function load(i,row=null){
  const ticket=++reading
  if(meta.samples)txt('case',tr('loading'))
  try{
    const key=meta.samples?.[i]?.geometry||'geometry'
    const [event,geo]=await Promise.all([api('event/'+i),key===s.geometryKey?s.geo:api(key)])
    if(ticket!==reading)return
    if(s.focus)clearFocus()
    if(key!==s.geometryKey)setGeometry(key,geo)
    if(meta.samples){
      const info=meta.samples[i]
      meta.profile=info.profile??meta.defaultProfile
      meta.offset=Object.hasOwn(info,'offset')?info.offset:meta.defaultOffset
    }
    s.tracks=new Map(event.tracks.filter(t=>!t.flag).map(t=>[t.id,t]))
    s.families=event.families||[]
    s.mainTrack=event.tracks.find(t=>canFocus(t)&&t.parent===0&&(event.light?.[t.id]||t.stepLight))||
      event.tracks.find(t=>canFocus(t)&&event.light?.[t.id])||event.tracks.find(canFocus)
    s.trackPage=0
    s.e=event;s.index=i;s.selected=null;s.range=null
    $('familyList').value=''
    $('series').value='digits'
    s.series=$('series').value
    $('notice').hidden=true
    if(!event.origin&&s.mode==='compare')s.mode='both'
    $('entry').value=i;$('prev').disabled=i===0;$('next').disabled=i===meta.count-1
    s.vertices=[...event.vertices,...event.tracks.filter(t=>event.signals.includes(t.id)).map(t=>({id:'Michel #'+t.id,pos:t.start,time:t.time}))]
    html('vtx',s.vertices.map((v,j)=>opt(j,v.id)).join(''))
    for(const id of ['x','y','z','fitTime'])$(id).value=''
    $('correction').value='truth'
    $('fit').value=-1
    describe()
    const layers=[...new Set(event.gates.map(g=>g.id.split(':')[0]))].filter(l=>s.layers.has(l))
    const available=layers.includes('ID')&&layers.includes('OD')
    for(const b of $('layer').children){
      const l=b.dataset.layer
      b.disabled=l==='pair'?!available:!layers.includes(l)
      b.hidden=l==='ID2'&&b.disabled
    }
    const paired=available&&s.pair&&!row
    const c=event.candidates.find(c=>row?.ids?.includes(c.id))
    if(c&&event.origin)s.mode='compare'
    selectGate(c?.gate||gatesFor(paired?'ID':layers[0])[0].id,c,paired)
    setTab('pmt')
    if(row?.tid&&!c)setTab('particle')
  }catch(err){error(err);$('entry').value=s.e?.entry??0}
}
$('prev').onclick=()=>load(s.e.entry-1)
$('next').onclick=()=>load(s.e.entry+1)
$('entry').onchange=()=>load($('entry').valueAsNumber)
$('layer').onclick=e=>{
  const layer=e.target.dataset.layer
  if(!layer)return
  if(s.focus)clearFocus()
  const pair=layer==='pair'
  if(pair&&!['2','3'].includes(s.mode))s.mode=s.three?'3':'2'
  if(pair&&!s.e.origin&&!['q','n'].includes($('metric').value))$('metric').value='n'
  s.selected=null
  selectGate(gatesFor(pair?'ID':layer)[0].id,null,pair)
}
$('series').onchange=()=>{s.series=$('series').value;s.selected=null;s.range=null;selectGate(s.gate,null,s.pair)}
$('metric').onchange=()=>{s.range=null;draw()}
function clearFocus(){
  s.focus=null
  if(s.prevCamera){Object.assign(s,s.prevCamera);s.prevCamera=null}
  s.zoom=1
  if(s.tab==='particle')inspect()
}
function canFocus(t){
  return !t.flag&&t.stop&&dist(t.start,t.stop)>0
}
function focusFamily(index){
  const vertex=s.families[index]
  if(!vertex)return
  s.focus=familyFocus(vertex,s.tracks,s.e.light)
  s.prevCamera??={yaw:s.yaw,pitch:s.pitch}
  s.yaw=s.focus.yaw
  s.pitch=.25
  $('familyList').value=index
  txt('familyTime',fmt(vertex.time)+' ns')
  showFocus()
}
$('familyList').onchange=e=>focusFamily(Number(e.target.value))
$('family').onclick=()=>{
  const k=s.focus?s.families.findIndex(v=>v.parent===s.focus.id||v.children.includes(s.focus.id)):-1
  focusFamily(Math.max(0,k))
}
function focusTrack(t){
  const center=t.start.map((v,i)=>(v+t.stop[i])/2)
  const points=[t.start,...(s.e.light?.[t.id]?.points||t.steps||[])]
  const size=Math.max(0.1,...points.map(p=>2.25*dist(p,center)))
  s.focus={id:t.id,pdg:t.pdg,center,size,start:t.start,stop:t.stop}
  showFocus()
}
function showFocus(){
  s.trackPage=0
  setTab('particle')
  $('particle').parentElement.scrollTop=0
  s.zoom=1
  s.truth=$('truth').checked=true
  if(s.mode==='compare'){s.three=true;txt('projection','2D')}
  else if(s.mode==='2'||s.mode==='rings')s.mode='3'
  draw()
}
$('reaction').onclick=()=>setTab('particle')
$('particle').onclick=e=>{
  if(e.target.matches('#trackPrev,#trackNext')){
    s.trackPage+=e.target.id==='trackNext'?1:-1
    inspect()
    $('particle').parentElement.scrollTop=0
  }
  if(e.target.matches('.zoomTrack'))focusTrack(s.e.tracks[e.target.dataset.index])
}
$('focusTrack').onclick=()=>{
  if(s.focus){clearFocus();draw()}
  else focusTrack(s.mainTrack)
}
$('truth').onchange=()=>{s.truth=$('truth').checked;if(s.focus)clearFocus();draw()}
$('modes').onclick=async e=>{
  const mode=e.target.dataset.mode
  if(!mode||(mode==='rings'&&!s.other&&!await loadOther(s.index===1?0:1)))return
  s.mode=mode
  if(s.focus)clearFocus()
  draw()
}
$('projection').onclick=()=>{s.three=!s.three;if(s.focus)clearFocus();txt('projection',s.three?'2D':'3D');draw()}
$('reset').onclick=()=>{clearFocus();Object.assign(s,{yaw:.94,pitch:.39});draw()}
$('refGate').onchange=()=>{resetReference();draw()}
function readWindow(lo,hi){
  const w=[$(lo).valueAsNumber,$(hi).valueAsNumber]
  if(w[1]>w[0])return w
  error(tr('win.bad'))
}
$('refLo').onchange=$('refHi').onchange=()=>{s.refWin=readWindow('refLo','refHi')||s.refWin;draw()}
$('lo').onchange=$('hi').onchange=()=>{s.win=readWindow('lo','hi')||s.win;syncWindow();draw()}
$('full').onclick=()=>{s.win=[...s.bounds];s.zoomTime=null;syncWindow();draw()}
$('zoom').onclick=()=>{s.zoomTime=[...s.win];syncWindow();draw()}
$('range').onclick=()=>modal(()=>[tr('range'),
  `<div class="row"><input type="number" id="lower" aria-label="${tr('lower')}" value="${$('lower')?.value??s.scale[0]}"> – <input type="number" id="upper" aria-label="${tr('upper')}" value="${$('upper')?.value??s.scale[1]}"><button id="fix">${tr('fix')}</button><button id="auto">${tr('auto')}</button></div>`,()=>{
    const done=range=>{s.range=range;$('modal').close();html('body','');draw()}
    $('auto').onclick=()=>done(null)
    $('fix').onclick=()=>{const w=readWindow('lower','upper');if(w)done(w)}
  }])
document.querySelector('.left').onclick=e=>{
  const b=e.target.closest('button')
  if(!b)return
  const {id,act}=b.dataset
  if(act==='gate')selectGate(id)
  if(act==='signal'){
    const d=s.e.diagnosis.find(d=>String(d.tid)===id)
    const gates=Object.keys(d.contributions||{}).filter(g=>g.split(':')[0]===s.layer)
    if(gates.length===1){
      s.series=$('series').value='digits'
      s.selected=null
      selectGate(gates[0])
    }
    $('vtx').value=s.vertices.findIndex(v=>v.id==='Michel #'+id)
    updateFit();$('truth').checked=s.truth=true
    const index=s.families.findIndex(v=>v.children.includes(d.tid))
    if(index>=0)focusFamily(index)
    else {clearFocus();setTab('particle');draw()}
  }
}
$('vtx').onchange=$('fit').onchange=$('correction').onchange=$('speed').onchange=()=>{updateFit();draw()}
function addFits(arr) {
  const old=getFits()
  if(!Array.isArray(arr)||!arr.length)throw Error(tr('vtx.empty'))
  const ids=new Set(old.map(f=>f.id))
  const list=arr.map(v=>{
    if(v.source!==meta.source||v.entry!==s.e.entry||v.event!==s.e.event||v.run!==s.e.run||
       ![...s.e.candidates.map(c=>c.id),'parent'].includes(v.candidate))throw Error(tr('vtx.mismatch'))
    if(v.frame!==(meta.frame||'WCSim')||!['cm','m','mm'].includes(v.unit)||typeof v.id!=='string'||!v.id||ids.has(v.id)||
       !Array.isArray(v.pos)||v.pos.length!==3||!v.pos.every(Number.isFinite)||
       (v.t0_ns!=null&&(v.basis!=='common_ns'||!Number.isFinite(v.t0_ns))))throw Error(tr('vtx.invalid'))
    ids.add(v.id)
    return {id:v.id,candidate:v.candidate,pos:v.pos.map(x=>x*({cm:1,m:100,mm:.1})[v.unit]),time:v.t0_ns??null}
  })
  fits.set(s.e.entry,old.concat(list));fitList(old.length);draw()
}
$('saveFit').onclick=()=>{
  try{
    addFits([{source:meta.source,entry:s.e.entry,run:s.e.run,event:s.e.event,candidate:s.candidate?.id||'parent',
      id:tr('vtx.manual',{n:getFits().length+1}),pos:['x','y','z'].map(k=>$(k).valueAsNumber),frame:meta.frame||'WCSim',unit:'cm',
      basis:'common_ns',t0_ns:$('fitTime').value===''?null:$('fitTime').valueAsNumber}])
  }catch(err){error(err)}
}
$('import').onchange=async e=>{
  try{addFits(JSON.parse(await e.target.files[0].text()))}catch(err){error(err)}
  e.target.value=''
}
const detector=$('detector')
function pick(e) {
  let best=null,score=75
  for(const p of picks){
    const d=(p.x-e.offsetX)**2+(p.y-e.offsetY)**2+(p.value?.count?0:4)
    if(d<score){best=p;score=d}
  }
  return best
}
detector.onpointerdown=e=>{
  detector.setPointerCapture(e.pointerId)
  drag={x:e.offsetX,y:e.offsetY,yaw:s.yaw,pitch:s.pitch,
        rotate:s.mode==='3'||(s.mode==='both'&&e.offsetX>detector.clientWidth/2)||(s.mode==='compare'&&s.three)}
  $('tip').hidden=true
}
detector.onpointermove=e=>{
  if(drag){
    if(drag.rotate){
      s.yaw=drag.yaw-(e.offsetX-drag.x)*.012
      s.pitch=Math.max(-1.55,Math.min(1.55,drag.pitch+(e.offsetY-drag.y)*.012))
      requestDraw()
    }
    return
  }
  const p=pick(e)
  $('tip').hidden=!p
  if(p){
    $('tip').style.left=Math.min(e.offsetX+12,detector.clientWidth-140)+'px'
    $('tip').style.top=Math.max(0,e.offsetY-62)+'px'
    txt('tip',p.id+'   '+(p.value?.count||0)+' hits\n'+fmt(p.value?.value)+' '+$('unit').textContent)
  }
}
detector.onpointerleave=()=>$('tip').hidden=true
detector.onpointercancel=()=>drag=null
detector.onpointerup=e=>{
  if(drag&&Math.hypot(e.offsetX-drag.x,e.offsetY-drag.y)<4){
    const p=pick(e)
    if(p){s.selected=p.id;setTab('pmt')}
  }
  drag=null;draw()
}
detector.onwheel=e=>{
  if(s.mode==='2'||s.mode==='rings'||(s.mode==='compare'&&!s.three))return
  e.preventDefault();s.zoom=Math.min(s.focus?.family?35:5,Math.max(s.focus?.family ? .04 : .4,s.zoom*Math.exp(-e.deltaY*.003)));requestDraw()
}
$('hist').onpointerdown=e=>{
  if(!toTime)return
  $('hist').setPointerCapture(e.pointerId);brush=toTime(e.offsetX)
}
$('hist').onpointermove=e=>{
  if(brush===null)return
  const t=toTime(e.offsetX)
  if(Math.abs(t-brush)>.01){s.win=[t,brush].sort((a,b)=>a-b).map(x=>Number(fmt(x)));syncWindow();requestDraw()}
}
$('hist').onpointerup=$('hist').onpointercancel=()=>brush=null
new ResizeObserver(requestDraw).observe(detector)

async function init(){
  meta=await api('meta');model=meta.model
  if(meta.samples){
    meta.defaultProfile=meta.profile
    meta.defaultOffset=meta.offset
  }
  if(window.hkRead){
    $('open').hidden=!screens
    $('returnViewer').hidden=!screens||!!window.hkInitialGallery
  }
  $('modes').querySelector('[data-mode=rings]').hidden=!meta.samples
  $('open').disabled=false
  txt('count','/ '+(meta.count-1));$('entry').max=meta.count-1
  await load(0)
  showInput()
  startLesson()
  $('samples').disabled=false
  if(window.hkRead&&screens&&!window.hkInitialGallery)exampleMenu()
  if(!window.hkRead)screens?.postMessage('ready')
}
init().catch(error)

// The five steps use the built-in light patterns, so they appear only with that catalog.
function startLesson(){
  if(meta.catalog!=='patterns'){$('lessonButton').hidden=true;return}
  const show=(i,after)=>async()=>{
    await load(i)
    s.mode=innerWidth>=1230?'both':'3'
    $('metric').value='q'
    after?.()
    draw()
  }
  Lesson.mount({button:$('lessonButton'),steps:5,actions:{
    1:show(0),
    2:show(0,()=>{$('metric').value='t';s.win=[110,250];syncWindow()}),
    3:show(0,async()=>{if(await loadOther(1)){s.mode='rings';draw()}}),
    4:show(4),
    5:show(5,()=>selectGate('ID:1')),
  }})
}
$('export').onclick=async()=>{
  const nativeSave=window.webkit?.messageHandlers?.saveSVG
  if(!nativeSave&&!window.showSaveFilePicker){error(tr('needSaver'));return}
  try {
    const file=nativeSave?null:await window.showSaveFilePicker({suggestedName:'HKsim-'+s.e.entry+'.svg',types:[{description:tr('svgType'),accept:{'image/svg+xml':['.svg']}}]})
    const plot=$('detector'),hist=$('hist')
    const settings={source:meta.source,entry:s.e.entry,run:s.e.run,event:s.e.event,profile:meta.profile,
      gate:s.pair?'ID+OD:*':s.gate,window:s.pair&&!s.e.origin?null:s.win,series:s.series,basis:s.e.origin?'common_ns':'raw_ns',offset:meta.offset,
      mode:s.mode,three:s.three,focus:s.focus,particles:s.e.particles,refGate:$('refGate').value,refWindow:s.refWin,metric:$('metric').value,
      range:s.scale,vertex:s.v,fit:s.fit,reference:$('correction').value,speed:$('speed').value,
      truth:s.truth,selected:s.selected,yaw:s.yaw,pitch:s.pitch,zoom:s.zoom,histZoom:s.zoomTime,
      model,candidate:s.candidate,warnings:s.e.warnings.map(say),
      kind:meta.kind,comparedWith:s.mode==='rings'?say(meta.samples[s.other.index].title):null}
    const w=plot.clientWidth,h=plot.clientHeight,h2=hist.clientHeight
    const title=`${meta.source}   run ${s.e.run}   event ${s.e.event}   ${settings.gate}   ${s.series}   ${settings.basis}   ${settings.window?'['+s.win.map(fmt).join(', ')+')':tr('allRecords')}`
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h+h2+100}" fill="#e2ecf8" font-family="sans-serif" font-size="12">
      <metadata>${esc(JSON.stringify(settings))}</metadata>
      <rect width="100%" height="100%" fill="#101b2a"/>
      <text x="12" y="22">${esc(title)}</text>
      <image x="0" y="32" width="${w}" height="${h}" href="${plot.toDataURL()}"/>
      <defs><linearGradient id="scale">${['396ff5','27bdf4','36e1bc','e1eb72','ff9849','fa5054'].map((v,i)=>`<stop offset="${20*i}%" stop-color="#${v}"/>`).join('')}</linearGradient></defs>
      <text x="12" y="${h+52}">${esc($('unit').textContent)}　${fmt(s.scale[0])}</text>
      <rect x="175" y="${h+43}" width="115" height="8" fill="url(#scale)"/><text x="300" y="${h+52}">${fmt(s.scale[1])}</text>
      <image x="0" y="${h+64}" width="${w}" height="${h2}" href="${h2?hist.toDataURL():''}"/>
      <text x="12" y="${h+h2+86}">${esc($('status').textContent)}</text></svg>`
    if(nativeSave){nativeSave.postMessage({entry:s.e.entry,svg});return}
    const stream=await file.createWritable()
    await stream.write(svg);await stream.close()
  }catch(err){if(err.name!=='AbortError')error(err)}
}
