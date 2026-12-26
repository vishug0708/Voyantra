const test=require('node:test'),assert=require('node:assert/strict')
const {prepare,service,mount}=require('./index.cjs')
const examples=require('./examples.json')
const draft=p=>({overview:p.name,highlights:['City'],faq:Array(3).fill({question:'Where?',answer:p.destination}),itinerary:Array.from({length:p.days},(_,i)=>({title:'Stop '+i,morning:'Walk',afternoon:'Tour',evening:'Dinner'}))})
function memory(){const m=new Map();return {get:k=>m.get(k),put:(k,id,x)=>m.set(k,x)}}
test('stays cover each night',()=>{for(const p of examples)assert.equal(prepare(p).stays.at(-1).checkOutDay,p.days)})
test('inconsistent nights',()=>assert.throws(()=>prepare({...examples[0],nights:4}),/review_required/))
test('invalid split',()=>assert.throws(()=>prepare({...examples[0],nightSplit:[3,2]})))
test('concurrent requests and changes',async()=>{
 let n=0;const get=service({cache:memory(),run:p=>{n++;return draft(p)}})
 await Promise.all(Array.from({length:20},()=>get(examples[0])))
 assert.equal((await get(examples[0])).source,'cache');assert.equal(n,1)
 await get({...examples[0],name:'Updated'});assert.equal(n,2)
})
test('bad model output and cooldown',async()=>{const get=service({cache:memory(),run:()=>({})});assert.equal((await get(examples[0])).reason,'invalid_draft');assert.equal((await get(examples[0])).reason,'retry_later')})
test('database outage skips paid requests',async()=>assert.equal((await service({cache:{get(){throw Error()}}})(examples[0])).reason,'cache_unavailable'))
test('supplier terms and personal fields stay local',async()=>{let input;const get=service({cache:memory(),run:p=>{input=p;return draft(p)}});const x=await get({...examples[0],email:'private',policies:['pending']});assert(!input.email&&!input.policies);assert.equal(x.bookable,false)})
test('no public unguarded mount',()=>assert.throws(()=>mount({},{pool:{execute(){}},lookup(){}})))
const {quote,mongoCache}=require('./index.cjs')
const rates={...examples[0],adultPaise:4899900,rooms:[
 {id:'suite',group:'room0',unit:'roomNight',stayIndex:0,deltaPaise:100000},
 {id:'deluxe',group:'room0',unit:'room',deltaPaise:50000}],
 transfers:[{id:'suv',group:'vehicle',unit:'trip',capacity:5,deltaPaise:300000}],
 activities:[{id:'tour',unit:'person',day:2,deltaPaise:45000}]}
test('quote ignores browser prices and uses stay nights',()=>{
 const q=quote(rates,{adults:2,adultPaise:1,optionIds:['suite','suv','tour']})
 assert.equal(q.totalPaise,10389800)
 assert.equal(q.bookable,false)
})
test('reject conflicts, duplicates, unknown add-ons and missing child price',()=>{
 for(const optionIds of [['suite','deluxe'],['tour','tour'],['fake']])
  assert.throws(()=>quote(rates,{adults:2,optionIds}),/invalid_selection/)
 assert.throws(()=>quote(rates,{adults:6,optionIds:['suv']}))
 assert.throws(()=>quote(rates,{adults:2,children:1}),/rate_unavailable/)
})
test('cache uses an upsert by digest and reads only draft payload',async()=>{
 const map=new Map()
 const c=mongoCache({collection:name=>{
  assert.equal(name,'voyantra_ai_drafts')
  return {findOne:q=>map.get(q._id),updateOne:(q,u,opt)=>{assert.ok(opt.upsert);map.set(q._id,u.$set)}}
 }})
 const get=service({cache:c,run:draft})
 for(const p of examples){
  assert.equal((await get(p)).source,'generated')
  assert.equal((await get(p)).source,'cache')
 }
 assert.equal(map.size,3)
})
test('mounted handlers return 404 for unknown packages and 422 for malformed dates',async()=>{
 const routes={}
 const register=(path,guard,fn)=>routes[path]=fn
 mount({get:register,post:register},{guard:()=>{},db:{collection:()=>({})},lookup:id=>id==='bad'?{...examples[0],id,nights:0}:null})
 const res={set(){},status(n){this.code=n;return this},json(){return this.code}}
 for(const fn of Object.values(routes)){
  assert.equal(await fn({params:{id:'none'}},res),404)
  assert.equal(await fn({params:{id:'bad'}},res),422)
 }
})

test('mount before Atlas is ready, serve after connection and recover after disconnect',async()=>{
 const store=new Map()
 let ready=false,calls=0,handler
 const db={collection(name){
  calls++
  if(!ready)throw Error('Database connection unavailable.')
  assert.equal(name,'voyantra_ai_drafts')
  return {
   findOne:async q=>store.get(q._id),
   updateOne:async(q,u)=>store.set(q._id,u.$set)
  }
 }}
 const p=examples[0]
 mount({get(path,guard,fn){handler=fn},post(){}},
  {db,guard:()=>{},run:draft,lookup:async()=>p})
 assert.equal(calls,0)
 const request=()=>handler({params:{id:p.id}},{set(){},json:x=>x})
 ready=true
 assert.equal((await request()).source,'generated')
 ready=false
 assert.equal((await request()).reason,'cache_unavailable')
 ready=true
 assert.equal((await request()).source,'cache')
})
