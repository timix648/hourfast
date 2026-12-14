"""Desk flow in SUSD between native nodes. T stands in for the worker here; the hosted phone wallet is the next test."""
from rpc import *
import sys,statistics as st
H=lambda h:h*3600*1000
inv=lambda n,h:rpc(n,'get_invoice',{'payment_hash':h})['status']
pay=lambda n,h:rpc(n,'get_payment',{'payment_hash':h})
def bal():
    f=lambda n,p:sum(int(c['local_balance'],16) for c in chans(n,pk(p))); return dict(E=f('E','D'),D=f('D','E')+f('D','T'),T=f('T','D'))
def mk(n,h,amt,delta): return rpc(n,'new_invoice',{'amount':S(amt),'currency':'Fibt','payment_hash':h,'hash_algorithm':'sha256','udt_type_script':U,'final_expiry_delta':hex(delta),'expiry':hex(3600),'description':'hourfast test'})['invoice_address']
def status(n,h,want,t=60): return wait(lambda:inv(n,h)==want,t,.15)[1]
def lock(amt):
    P=os.urandom(32); h='0x'+hashlib.sha256(P).hexdigest()
    a=mk('D',h,amt,H(59)); t=time.time(); rpc('E','send_payment',{'invoice':a,'tlc_expiry_limit':hex(H(64))}); status('D',h,'Received'); return '0x'+P.hex(),h,time.time()-t
res=[]
for k in range(5):
    b=bal(); P,h,tl=lock(24); early=inv('D',h)
    t=time.time(); rpc('D','send_payment',{'invoice':mk('T',h,24,H(12)),'tlc_expiry_limit':hex(H(17))}); status('T',h,'Received'); unpaid=pay('D',h)['status']
    rpc('T','settle_invoice',{'payment_hash':h,'payment_preimage':P})
    wait(lambda:pay('D',h)['status']=='Success',60,.15); tp=time.time()-t; got=pay('D',h).get('payment_preimage')
    t=time.time()
    try: rpc('D','settle_invoice',{'payment_hash':h,'payment_preimage':got or P}); how='desk learned secret' if got==P else f'NO PREIMAGE {got}'
    except RpcError as e: how='settled by node: '+str(e)[:90]
    status('D',h,'Paid'); wait(lambda:pay('E',h)['status']=='Success',60,.15); tc=time.time()-t; time.sleep(1.5)
    a=bal(); d={x:(a[x]-b[x])/1e8 for x in a}; ok=d=={'E':-24.0,'D':0.0,'T':24.0}; res.append((ok,tl,tp,tc)); print('PAY',k+1,'OK' if ok else 'WRONG',d,f'lock {tl:.1f}s pay {tp:.1f}s collect {tc:.1f}s |',early,unpaid,how,h[:14],flush=True)
for k in range(5):
    b=bal(); P,h,tl=lock(24); t=time.time(); rpc('D','cancel_invoice',{'payment_hash':h}); wait(lambda:pay('E',h)['status']=='Failed',60,.15); tb=time.time()-t; time.sleep(1.5); a=bal(); ok=a==b; res.append((ok,tl,tb,0)); print('CANCEL',k+1,'OK' if ok else ('WRONG',a,b),f'lock {tl:.1f}s back {tb:.1f}s',h[:14],flush=True)
P,h,_=lock(24)
try: rpc('D','settle_invoice',{'payment_hash':h,'payment_preimage':'0x'+os.urandom(32).hex()}); print('THEFT WRONG: accepted a fake secret')
except RpcError as e: print('THEFT TEST OK, fake secret refused:',str(e)[:110])
rpc('D','cancel_invoice',{'payment_hash':h})
print('TOTAL',sum(r[0] for r in res),'of',len(res))
