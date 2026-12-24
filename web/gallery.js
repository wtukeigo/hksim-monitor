// File-based distribution. Load only geometry, the catalog and the requested event.
// Script tags work under file: without a server or relaxed WebKit permissions.
const pending=new Map()
const keys=[/^(meta|geometry|event\/\d{1,2})$/]
window.hkData=async(key,data)=>{
  const task=pending.get(key)
  if(!task)return
  try{
    const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0))
    const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
    task.resolve(await new Response(stream).json())
  }catch(err){task.reject(err)}
  finally{pending.delete(key)}
}
window.hkRead=key=>{
  if(!keys.some(k=>k.test(key)))throw Error(I18N.t('notRegistered'))
  if(pending.has(key))return pending.get(key).promise
  const script=document.createElement('script')
  const promise=new Promise((resolve,reject)=>pending.set(key,{resolve,reject}))
  const task=pending.get(key)
  task.promise=promise
  script.onerror=()=>{
    pending.delete(key)
    script.remove()
    task.reject(Error(I18N.t('unzipFirst')))
  }
  script.onload=()=>script.remove()
  script.src='data/'+key.replace('/','-')+'.js'
  document.head.append(script)
  return promise
}
