const {prepare,generate,safe}=require('./index.cjs')
const p=prepare(require('./examples.json')[0])
generate(p).then(x=>console.log('Gemini OK | Dubai |',x.itinerary.length,'days |',x.faq.length,'FAQs')).catch(e=>{console.error('Gemini check failed:',safe(e));process.exitCode=1})
