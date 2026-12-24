import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import '../web/i18n.js'
import {aggregate,delta,dist,inWindow,time,unwrap,particleLabel,trackSegments,familyFocus,drawDetector,trackColor} from '../web/view.js'
// A classic script, like in the page.
(0,eval)(readFileSync(new URL('../web/strings.js',import.meta.url),'utf8'))

const p=['ID:2',30,40,0,1]
const map=new Map([[p[0],p]])
const hits=[[p[0],'ID:0',951,1,1],[p[0],'ID:0',955,2,5],[p[0],'ID:0',956,100,6]]
test('half-open window, count is not number of PMTs',()=>{
  assert.equal(inWindow(1,[1,6]),true)
  assert.equal(inWindow(6,[1,6]),false)
  const a=aggregate(hits,[1,6],'q',map)
  assert.deepEqual([a.active,a.q,a.n,a.map.get('ID:2').value],[1,3,2,3])
  assert.equal(time(['ID:2','ID:0',950,1,null]),950)
  assert.equal(time(['ID:2','ID:0',950,1,0]),0)
})
test('known displacement, cm/ns and missing t0',()=>{
  const ref={pos:[0,0,0],time:-4}
  assert.deepEqual(delta(p.slice(1,4),ref.pos),[30,40,0])
  assert.equal(dist(p.slice(1,4),ref.pos),50)
  const value=(metric,r)=>aggregate(hits,[1,6],metric,map,r,10).map.get(p[0]).value
  assert.equal(value('res',ref),0)
  assert.equal(value('dt',ref),5)
  assert.equal(value('t',ref),1)
  assert.equal(value('n',ref),2)
  assert.equal(value('res',null),undefined)
})
test('side seam, center offsets and mirrored caps',()=>{
  const geo={center:[1,2,3],radius:10,height:20}
  const xy=(x,y,z,f)=>unwrap(['ID:1',x+1,y+2,z+3,f],geo)
  assert.ok(xy(-10,.00001,0,1)[0]>31.4)
  assert.ok(xy(-10,-.00001,0,1)[0]<-31.4)
  assert.equal(xy(10,0,5,1)[1],-5)
  assert.equal(xy(0,3,10,0)[0],3)
  assert.equal(xy(0,3,-10,2)[0],3)
  assert.ok(xy(1,0,10,0)[1]>xy(-1,0,10,0)[1])
  assert.ok(xy(1,0,-10,2)[1]<xy(-1,0,-10,2)[1])
})
test('saved particle labels, signed K, no forced decay',()=>{
  const p={incoming:[2212],primary:[2212],saved:[2212],decays:[{parent:2212,children:[-12,321]}]}
  assert.equal(particleLabel(p),'一次 p　·　崩壊（保存分） p → ν̅ₑ + K⁺')
  assert.equal(particleLabel({incoming:[],primary:[],saved:[],decays:[]}),'粒子情報なし')
  assert.equal(particleLabel({...p,incoming:[],primary:[11,11,22],decays:[]}),'一次 2×e⁻ + γ')
  I18N.set('en')
  assert.equal(particleLabel(p),'primary p　·　stored decays p → ν̅ₑ + K⁺')
  I18N.set('ja')
})
test('display segments follow photon samples, not energy or gate times',()=>{
  const t={start:[0,0,0],stop:[5,0,0]}, points=[[1,0,0],[2,1,0],[4,0,0]]
  const segments=trackSegments(t,{points})
  assert.deepEqual(segments.map(s=>s.style),['unlit','lit','unlit'])
  assert.deepEqual(segments[1].points,points)
  assert.deepEqual(segments[2].points,[points.at(-1),t.stop])
  assert.equal(trackSegments(t)[0].style,'unknown')
  assert.equal(trackSegments(t,{points:[points[0]]})[1].points.length,1)
  assert.deepEqual(trackSegments({...t,steps:points,stepLight:[true,false]}).map(s=>s.style),['lit','unlit'])
})

test('decay focus keeps Michel daughter visible even with escaping neutrinos',()=>{
  const center=[15,0,0],vertex={parent:1,children:[2,3],center,pdg:13}
  const tracks=new Map([[1,{start:[-300,0,0],pdg:13}],[2,{id:2,stop:[15,3,0],pdg:11}],[3,{stop:[9999,0,0],pdg:-12}]])
  const f=familyFocus(vertex,tracks)
  assert.equal(f.size,3*2.65)
  assert.equal(f.center,center)
  assert.equal(f.id,1)
  assert.equal(f.lead,2)
  assert.ok(Math.abs(Math.sin(f.yaw))<1e-6)
  assert.equal(familyFocus(vertex,tracks,{2:{points:[[15,5,0]]}}).size,5*2.65)
})

test('paired views keep PMT namespaces separate and project the same decay point in parent color',()=>{
  const fills=[]
  let arc
  const c=new Proxy({
    arc(x,y,r){arc=[x,y,r]},
    fill(){fills.push([...arc,this.fillStyle])}
  },{get:(o,k)=>o[k]??(()=>{})})
  const canvas={clientWidth:800,clientHeight:400,getContext:()=>c}
  const layers=new Map(['ID','OD'].map(l=>[l,[[l+':1',0,0,0,1]]]))
  const state={geo:{radius:100,height:200,center:[0,0,0]},layers,truth:true,
    yaw:0,pitch:0,zoom:1,e:{tracks:[]},vertices:[],families:[{pdg:321,center:[0,0,0]}]}
  const agg=aggregate([['OD:1','OD:0',1,2,1]], [0,2],'q')
  const panes=['ID','OD'].map(layer=>({layer,three:true,agg,label:layer}))
  globalThis.devicePixelRatio=1
  try{
    const picks=drawDetector(canvas,state,panes,[0,2])
    assert.deepEqual(picks.map(p=>[p.idx,p.id,p.value?.count]),[[0,'ID:1',undefined],[1,'OD:1',1]])
    assert.deepEqual(fills.filter(f=>f[3]===trackColor(321)).map(f=>f.slice(0,3)),[[200,206,4],[600,206,4]])
    fills.length=0
    state.truth=false
    drawDetector(canvas,state,panes,[0,2])
    assert.ok(!fills.some(f=>f[3]===trackColor(321)))
  }finally{delete globalThis.devicePixelRatio}
})
