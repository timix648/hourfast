import { createWallet } from '/wallet/wallet.js'; const $=i=>document.getElementById(i), t=()=>new Date().toTimeString().slice(0,8), p=m=>{$('o').textContent+=t()+' '+m+'\n'}, head=m=>{if($('h').textContent!==m){$('h').textContent=m;p(m)}}, sleep=ms=>new Promise(r=>setTimeout(r,ms));
const w=window.w=createWallet({passkey:new URLSearchParams(location.search).has('lock')}); let lastS=''; w.onStatus((s,m)=>{const x=s+(m?': '+m:'');if(x!==lastS){lastS=x;p('wallet '+x)} if(!window.joined&&s==='starting')head((m||'Starting')+'. First time takes about 2 minutes. Keep this open.')});
const api=async(path,b,k)=>{for(let i=0;;i++)try{const r=await fetch('/api'+path,b?{method:'POST',headers:{'content-type':'application/json',...(k?{authorization:'Bearer '+k}:{})},body:JSON.stringify(b)}:{}),d=await r.json();if(!r.ok)throw Error(d.message);return d}catch(e){if(!(e instanceof TypeError)||i>8)throw e;await sleep(1500)}};
const done=s=>[...s.blocks,s.trip].every(b=>['CLAIMED','RETURNED','REVIEW'].includes(b.state)), usd=c=>'$'+(c/100).toFixed(2);
async function watch(j){ $('go').hidden=$('late').hidden=true; const k=JSON.parse(localStorage.t2); await w.startReceiving(k.id,k.w);
 for(;;){ try{ const {shift:s}=await api('/shifts/'+k.id); window.shift=s;
  if(s.state==='SETTING_ASIDE')head('Setting the pay aside'); else if(s.state==='SET_ASIDE'){ if(!s.trip.hasInvoice)head('Getting your trip pay ready'); else if(k.late)await api(`/shifts/${k.id}/cancel`,{},k.f); else await api(`/shifts/${k.id}/clock-in`,{doorCode:k.d},k.w); }
  else if(s.state==='IN_PROGRESS'&&!s.blocks[0].hasInvoice)head('Getting your pay ready. Keep this open.');
  else if(s.state==='IN_PROGRESS'&&s.blocks[0].state==='STARTED')head('NOW close this page or lock the phone. Wait 2 minutes, then open the link again.');
  else if(done(s)){ const b=await w.balanceCents(); head((k.late?'They cancelled. ':'Shift finished. ')+usd(s.totals.paidCents)+' paid. Your balance: '+usd(b)); for(const e of s.events)p('  '+e.at.slice(11,19)+' '+e.text); localStorage.removeItem('t2'); break; }
  else head('Your pay is on its way'); }catch(e){ if(!(e instanceof TypeError))p('retry: '+e.message) } await sleep(1000); }
 $('go').hidden=$('late').hidden=false; }
async function start(late){ $('go').hidden=$('late').hidden=true; try{ head('Posting a test shift'); const a=await api('/shifts',{title:'Phone test',blocks:1,payPerBlockCents:200,tripPayCents:100,demoBlockSeconds:60,startsAt:new Date(Date.now()+600000).toISOString()}), id=a.shift.id, hashes=await w.makeHashes(id,2), x=await api(`/shifts/${id}/accept`,{workerName:'Phone',hashes});
 localStorage.t2=JSON.stringify({id,f:a.firmKey,w:x.workerKey,d:a.doorCode,late}); await api(`/shifts/${id}/set-aside`,{},a.firmKey); await watch(); }catch(e){head('Stopped: '+e.message);$('go').hidden=$('late').hidden=false} }
$('go').onclick=()=>start(false); $('late').onclick=()=>start(true);
for(let i=0;;i++)try{ await w.join(); break }catch(e){ p('FAILED '+e.message); if(i>6){head('It did not work: '+e.message);throw e} await sleep(4000) }
window.joined=true; if(localStorage.t2)watch(); else { head('Your wallet is ready. Balance: '+usd(await w.balanceCents())); $('go').hidden=$('late').hidden=false; }
