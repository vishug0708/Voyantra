const test=require('node:test'),assert=require('node:assert/strict')
const {prepare,service,mongoCache,mount}=require('./index.cjs')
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
test('no public unguarded mount',()=>assert.throws(()=>mount({},{AiDraftModel:{findOne(){}},lookup(){}})))
test('mongoCache stores and retrieves AI drafts',async()=>{
 const store=new Map()
 const FakeModel={
  findOne(q){return {lean:async()=>store.get(q.cacheKey)||null}},
  async findOneAndUpdate(q,u){store.set(q.cacheKey,u.$set);return u.$set}
 }
 const get=service({cache:mongoCache(FakeModel),run:p=>draft(p)})
 assert.equal((await get(examples[0])).source,'generated')
 assert.equal((await get(examples[0])).source,'cache')
})
