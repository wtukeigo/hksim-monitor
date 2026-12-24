const tr=(key,values)=>globalThis.I18N.t(key,values)
export const fmt = x => Number.isFinite(x) ? String(Math.round(x*100)/100) : '—'
export const delta = (a,b) => a.map((x,i)=>x-b[i])
export const dist = (a,b) => Math.hypot(...delta(a,b))
export const inWindow = (v,win) => Number.isFinite(v) && v>=win[0] && v<win[1]
export const time = h => h[4] ?? h[2]
export function aggregate(hits,win,metric,points,ref,speed) {
  const map = new Map()
  let n=0,q=0
  for (const h of hits) {
    const id=h[0], t=time(h)
    if(!map.has(id)) map.set(id,{count:0,q:0,t:Infinity})
    if(!inWindow(t,win)) continue
    const v=map.get(id)
    v.count++; n++; q+=h[3]??0; v.q+=h[3]??0; v.t=Math.min(t,v.t)
    if(h[3]==null) v.missing=true
  }
  let active=0,min=Infinity,max=-Infinity
  for (const [id,v] of map) {
    if(!v.count) continue
    active++
    if(metric==='q') v.value=v.missing?null:v.q
    else if(metric==='n') v.value=v.count
    else if(metric==='t') v.value=v.t
    else if(ref && Number.isFinite(ref.time)) {
      v.value=v.t-ref.time
      if(metric==='res') v.value=speed>0?v.value-dist(points.get(id).slice(1,4),ref.pos)/speed:null
    }
    if(Number.isFinite(v.value)){min=Math.min(min,v.value); max=Math.max(max,v.value)}
  }
  return {map,n,q,active,min,max}
}

export function unwrap([,x,y,z,face],geo) {
  const [cx,cy,cz]=geo.center, r=geo.radius
  x-=cx;y-=cy;z-=cz
  const offset=geo.height/2+r*1.12
  if(face===1) return [r*Math.atan2(y,x),-z]
  // Joined at +X. Increasing azimuth goes right. Opposite caps are mirrored.
  return [y,face===0?x-offset:offset-x]
}

const colors=[[57,111,245],[39,189,244],[54,225,188],[225,235,114],[255,152,73],[250,80,84]]
const palette=Array.from({length:256},(_,i)=>{
  const k=i/51, a=Math.min(4,Math.floor(k))
  return 'rgb('+colors[a].map((x,j)=>Math.round(x+(colors[a+1][j]-x)*(k-a))).join(',')+')'
})
function setup(canvas) {
  const w=canvas.clientWidth,h=canvas.clientHeight,d=Math.min(devicePixelRatio,2)
  if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){
    canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)
  }
  const c=canvas.getContext('2d')
  c.setTransform(d,0,0,d,0,0); c.clearRect(0,0,w,h)
  c.font='11px -apple-system,sans-serif'
  return {c,w,h}
}
function line(c,pts,col,width=1) {
  c.beginPath()
  pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y))
  c.strokeStyle=col;c.lineWidth=width;c.stroke()
}
function dot(c,x,y,r,col,outline=false) {
  c.beginPath();c.arc(x,y,r,0,2*Math.PI)
  if(outline){c.strokeStyle=col;c.lineWidth=1.25;c.stroke()}
  else{c.fillStyle=col;c.fill()}
}
function arrow(c,a,b,color) {
  line(c,[a,b],color,2)
  const phi=Math.atan2(b[1]-a[1],b[0]-a[0])
  for (const d of [-.45,.45]) line(c,[b,[b[0]-8*Math.cos(phi+d),b[1]-8*Math.sin(phi+d)]],color,2)
}
const names={11:'e⁻','-11':'e⁺',13:'μ⁻','-13':'μ⁺',15:'τ⁻','-15':'τ⁺',22:'γ',211:'π⁺','-211':'π⁻',111:'π⁰',
  2212:'p','-2212':'p̅',2112:'n','-2112':'n̅',12:'νₑ',14:'νμ',16:'ντ','-14':'ν̅μ','-12':'ν̅ₑ','-16':'ν̅τ',
  321:'K⁺','-321':'K⁻',311:'K⁰','-311':'K̅⁰',130:'K⁰L',310:'K⁰S'}
export const particleName=pdg=>pdg==null?tr('unknownParent'):names[pdg]||'PDG '+pdg
export const trackColor=pdg=>({11:'#feb666',13:'#c099ff',22:'#fcdf74',211:'#70d7ff',111:'#70d7ff',321:'#61edac',311:'#61edac',2212:'#fd859f',12:'#93abc8',14:'#829adf',16:'#a2c9cf'})[Math.abs(pdg)]||'#a4b8d0'

export function particleLabel({incoming,primary,saved,decays}){
  const list=ids=>{
    const counts=new Map()
    for(const id of ids)counts.set(id,(counts.get(id)||0)+1)
    return [...counts].map(([id,n])=>(n>1?n+'×':'')+particleName(id)).join(' + ')
  }
  const parts=[]
  if(incoming.length&&list(incoming)!==list(primary))parts.push(tr('sum.incoming',{list:list(incoming)}))
  if(primary.length)parts.push(tr('sum.primary',{list:list(primary)}))
  if(!parts.length&&saved.length)parts.push(tr('sum.saved',{list:list(saved)}))
  if(decays.length)parts.push(tr('sum.decays',{list:decays.map(d=>particleName(d.parent)+' → '+list(d.children)).join(' / ')}))
  return parts.join('　·　')||tr('sum.none')
}

export function trackSegments(t,light){
  if(t.steps?.length>1){
    return t.steps.slice(1).map((p,i)=>({
      style:t.stepLight?.[i]==null?'unknown':t.stepLight[i]?'lit':'unlit',points:[t.steps[i],p]
    }))
  }
  const ps=light?.points
  if(!ps?.length)return t.stop?[{style:'unknown',points:[t.start,t.stop]}]:[]
  const segments=[{style:'unlit',points:[t.start,ps[0]]},{style:'lit',points:ps}]
  if(t.stop)segments.push({style:'unlit',points:[ps.at(-1),t.stop]})
  return segments
}

function drawTrack(c,t,light,project,r){
  const col=trackColor(t.pdg), segments=trackSegments(t,light)
  if(!segments.length&&t.direction)arrow(c,project(t.start),project(t.start.map((x,j)=>x+r*.25*t.direction[j])),col)
  c.save()
  c.lineJoin='round'
  for(const {style,points} of segments){
    const path=points.map(project)
    if(path.length===1){dot(c,path[0][0],path[0][1],1.8,col);continue}
    c.globalAlpha=style==='unknown'?.56:1
    c.lineCap=style==='unknown'?'butt':'round'
    c.setLineDash(style==='unknown'?[6,5]:style==='unlit'?[.1,5]:[])
    line(c,path,col,style==='unknown'?1.4:2.7)
  }
  c.restore()
}

const isNeutrino=t=>[12,14,16].includes(Math.abs(t.pdg))

export function familyFocus(vertex,tracks,light={}){
  const center=vertex.center
  const children=vertex.children.map(id=>tracks.get(id))
  const visible=children.filter(t=>!isNeutrino(t))
  // Frame the decay products. Long incoming muons and escaping neutrinos
  // must not shrink a few-centimeter Michel track to a single pixel.
  let radius=0,far=center,lead=visible[0]
  for(const t of visible){
    for(const p of [t.stop,...(light[t.id]?.points||t.steps||[])]){
      if(!p)continue
      const r=dist(p,center)
      if(r>radius){radius=r;far=p;lead=t}
    }
  }
  // Start nearly perpendicular to the longest visible daughter displacement.
  const yaw=Math.atan2(far[1]-center[1],far[0]-center[0])+Math.PI/2
  return {...vertex,family:true,id:vertex.parent,lead:lead?.id,yaw,size:2.65*(radius>0.01?radius:30)}
}

function decayPoint(c,x,y,pdg){
  dot(c,x,y,6,'#071121')
  dot(c,x,y,5,'white',true)
  dot(c,x,y,4,trackColor(pdg))
}
function drawFamily(c,s,focus,project,scale,left,width,h){
  const parent=s.tracks.get(focus.parent)
  const children=focus.children.map(id=>s.tracks.get(id))
  const center=project(focus.center)
  const labels=[]
  // Neutrinos are direction guides. All other segments retain the normal scale.
  for(const t of [parent,...children]){
    if(!t)continue
    const incoming=t===parent
    const col=trackColor(t.pdg)
    let endpoint=incoming?t.start:t.stop
    if(!incoming&&isNeutrino(t)&&t.direction){
      endpoint=t.start.map((v,i)=>v+t.direction[i]*focus.size*.30)
      c.save();c.globalAlpha=.78
      arrow(c,center,project(endpoint),col)
      c.restore()
    }else drawTrack(c,t,s.e.light?.[t.id],project,focus.size)
    if(!endpoint)continue
    const [x,y]=project(endpoint)
    const dx=x-center[0],dy=y-center[1]
    const factor=Math.min(1,(width*.5-48)/Math.max(1,Math.abs(dx)),(h*.5-65)/Math.max(1,Math.abs(dy)))
    const tx=Math.max(left+4,Math.min(left+width-78,center[0]+dx*factor-16))
    let ty=Math.max(60,Math.min(h-28,center[1]+dy*factor+(dy>0?18:-12)))
    while(labels.some(([a,b])=>Math.abs(a-tx)<68&&Math.abs(b-ty)<15))ty+=16
    labels.push([tx,ty])
    c.fillStyle=col
    c.fillText(tr(incoming?'draw.parent':'draw.daughter',{name:particleName(t.pdg)}),tx,ty)
  }
  decayPoint(c,...center.slice(0,2),focus.pdg)
  c.fillStyle='#b4c7dd'
  c.fillText(tr(focus.generated?'draw.atRest':'draw.offscreen'),left+16,h-12)
}

export function drawDetector(canvas,s,panes,range) {
  const {c,w,h}=setup(canvas), geo=s.geo, r=geo.radius,H=geo.height
  const width=w/panes.length
  const picks=[]
  panes.forEach(({three,agg,label,layer},idx)=>{
    const left=idx*width, cx=left+width/2,cy=h/2+6
    c.save();c.beginPath();c.rect(left,0,width,h);c.clip()
    if(idx) line(c,[[left,0],[left,h]],'#27374a')
    c.fillStyle='#a4bbd4';c.fillText(label,left+16,16)
    const focus=three&&s.truth&&s.focus
    const scale=Math.max(.0001,three?(focus?Math.min(width-64,h-90)/focus.size:Math.min((width-32)/(2.65*r),(h-55)/(H*1.05+1.23*r)))*s.zoom:
        Math.min((width-36)/(2*Math.PI*r),(h-58)/(H+4.24*r)))
    const C=Math.cos(s.yaw),S=Math.sin(s.yaw),u=Math.cos(s.pitch),v=Math.sin(s.pitch)
    const flat=([x,y])=>[cx+x*scale,cy+y*scale,0]
    function project(pos) {
      const [x,y,z]=delta(pos,focus?focus.center:geo.center),d=x*C+y*S
      return [cx+(y*C-x*S)*scale,cy+(d*v-z*u)*scale,d*u+z*v]
    }
    const edge='#42607b'
    if(three) {
      const point=(a,z)=>project([r*Math.cos(a)+geo.center[0],r*Math.sin(a)+geo.center[1],z+geo.center[2]])
      if(focus){
        const length=10**Math.floor(Math.log10(100/scale))
        let caption=tr(focus.family?'decayPoint':'draw.track',focus)
        c.fillText(caption+'　'+particleName(focus.pdg)+'　'+fmt(length)+' cm',left+16,35)
        line(c,[[left+16,42],[left+16+length*scale,42]],'#a4bbd4',2)
      }else if(geo.boundary) {
        for(const z of [-H/2,0,H/2])
          line(c,Array.from({length:101},(_,i)=>point(i*Math.PI/50,z)),z?edge:'#2a435b')
        for(let a=0;a<12;a++) line(c,[point(a*Math.PI/6,-H/2),point(a*Math.PI/6,H/2)],'#28425a')
      }
      for(const [j,col] of ['#ff9696','#72e3c9','#77b5ff'].entries()){
        const a=project((focus?focus.center:geo.center).map((p,i)=>p+(i===j?24/scale:0)))
        const end=[left+38+a[0]-cx,h-34+a[1]-cy]
        line(c,[[left+38,h-34],end],col,1.6);c.fillStyle=col;c.fillText('XYZ'[j],end[0]+1,end[1]-2)
      }
      if(!focus?.family){c.fillStyle='#7892ad';c.textAlign='right';c.fillText(tr('draw.rotate'),left+width-14,h-12);c.textAlign='left'}
    } else {
      if(geo.boundary){
        c.strokeStyle=edge;c.strokeRect(cx-Math.PI*r*scale,cy-H/2*scale,Math.PI*2*r*scale,H*scale)
        for(const sign of [-1,1])dot(c,cx,cy+sign*(H/2+r*1.12)*scale,r*scale,edge,true)
      }
      c.fillStyle='#7892ad'
      c.fillText(tr('draw.top'),cx+r*scale+10,cy-(H/2+r*1.12)*scale)
      c.fillText(tr('draw.bottom'),cx+r*scale+10,cy+(H/2+r*1.12)*scale)
      c.fillText('−π',cx-Math.PI*r*scale,cy+H/2*scale+14)
      c.fillText('+π',cx+Math.PI*r*scale-14,cy+H/2*scale+14)
    }
    const lit=[]
    const base=Math.max(.55,Math.min(2.3,r*scale*.014))
    for(const p of focus?[]:s.layers.get(layer)){
      const [x,y,z]=three?project(p.slice(1,4)):flat(unwrap(p,geo))
      const value=agg.map.get(p[0])
      if(x<left||x>left+width||y<0||y>h)continue
      picks.push({x,y,id:p[0],value,three,z,idx})
      if(value?.count)lit.push([x,y,z,value,p[0]])
      else {
        c.fillStyle=value?'#6e8098':three?(z>0?'#4a69868c':'#30486780'):'#38516a'
        c.fillRect(x-base/2,y-base/2,base,base)
      }
    }
    lit.sort((a,b)=>a[2]-b[2])
    for(const [x,y,z,val,id] of lit) {
      const k=(val.value-range[0])/(range[1]-range[0])
      const col=palette[Math.min(255,Math.max(0,Math.round(k*255)))]
      const rad=Math.min(5,Math.max(1.45,base*1.7))*(three?.9:1)
      if(!Number.isFinite(val.value)){c.fillStyle='white';c.fillText('×',x-3,y+3);continue}
      c.globalAlpha=three&&z<0?.74:1
      if(k>.48){c.globalAlpha*=.13;dot(c,x,y,rad*2,col);c.globalAlpha=1}
      dot(c,x,y,rad,col)
      c.globalAlpha=1
      if(k<0||k>1) dot(c,x,y,rad+1,'#fff',true)
    }
    let drawn=false
    if(drawn){
      // Drawn by a dedicated view.
    }else if(focus?.family){
      drawFamily(c,s,focus,project,scale,left,width,h)
    }else if(three && s.truth) {
      for(const t of s.e.tracks){
        if(t.flag||focus&&t.id!==focus.id)continue
        drawTrack(c,t,s.e.light?.[t.id],project,r)
      }
      for (const t of s.vertices){
        const [x,y]=project(t.pos); dot(c,x,y,4,'#fddd70');dot(c,x,y,6,'#fff',true)
      }
      if(focus){
        const a=project(focus.start),b=project(focus.stop)
        c.fillStyle='#cedff5'
        c.fillText(tr('draw.start'),a[0]-11,a[1]-14)
        c.fillText(tr('draw.stop'),b[0]-11,b[1]+23)
      }
      if(s.v && s.fit)arrow(c,project(s.v.pos),project(s.fit.pos),'#fff')
    }
    if(three && s.fit && !focus?.family) {
      const [x,y]=project(s.fit.pos);dot(c,x,y,5,'#ff779a',true)
    }
    if(three&&s.truth&&!focus?.family){
      for(const v of s.families){
        if(focus&&v.parent!==focus.id&&!v.children.includes(focus.id))continue
        const [x,y]=project(v.center)
        decayPoint(c,x,y,v.pdg)
      }
    }
    const sel=picks.find(p=>p.id===s.selected&&p.idx===idx)
    if(sel){dot(c,sel.x,sel.y,7,'white',true);dot(c,sel.x,sel.y,10,'#53dcc7',true)}
    c.restore()
  })
  return picks
}

export function histogram(canvas,hits,bounds,win,zoom,gates,markers) {
  const {c,w,h}=setup(canvas)
  const left=31,right=w-15,bottom=h-22, top=zoom?30:12
  const [a,b]=zoom||bounds
  const px=t=>left+(t-a)/(b-a)*(right-left)
  const n=Math.max(20,Math.floor((right-left)/4))
  function bars([lo,hi],y,base,small) {
    const bins=new Uint32Array(n)
    for(const hit of hits) if(inWindow(time(hit),[lo,hi]))bins[Math.floor((time(hit)-lo)/(hi-lo)*n)]++
    const max=Math.max(1,...bins),step=(right-left)/n
    if(!small)for(const f of [0,.5,1]) {
      const yy=base-(base-y)*f
      line(c,[[left,yy],[right,yy]],'#283b4e')
      c.fillStyle='#8ba1b9';c.textAlign='right';c.fillText(String(Math.round(max*f)),left-5,yy+3)
    }
    bins.forEach((v,i)=>{
      c.fillStyle=inWindow(lo+(i+.5)*(hi-lo)/n,win)?'#4bdac9':'#435b75'
      c.fillRect(left+i*step,base,step-.8,-v/max*(base-y))
    })
  }
  if(zoom) bars(bounds,1,17,true)
  c.save();c.beginPath();c.rect(left,0,right-left,h);c.clip()
  for(const g of gates)if(g.span){
    c.fillStyle='#28476a55';c.fillRect(px(g.span[0]),top,px(g.span[1])-px(g.span[0]),bottom-top)
  }
  c.fillStyle='#37d3c216';c.fillRect(px(win[0]),top,px(win[1])-px(win[0]),bottom-top)
  c.restore()
  bars([a,b],top,bottom,false)
  c.textAlign='center';c.fillStyle='#8ba1b9'
  for(let j=0;j<=5;j++)c.fillText(fmt(a+(b-a)*j/5),Math.min(w-22,px(a+(b-a)*j/5)),h-5)
  for(const t of markers)if(t>=a&&t<b) {
    c.setLineDash([3,3]);line(c,[[px(t),top],[px(t),bottom]],'#ffbb68');c.setLineDash([])
  }
  for(const t of win)if(t>=a&&t<=b){
    line(c,[[px(t),top],[px(t),bottom]],'#73ede0',1.4)
    dot(c,px(t),top,3,'#73ede0')
  }
  return x=>a+Math.max(0,Math.min(1,(x-left)/(right-left)))*(b-a)
}
