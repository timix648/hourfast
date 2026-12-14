"""Firm E -> desk D -> LSP T -> Ada's hosted wallet. Ada's phone is a separate process; when it is not running, the phone is off."""
from rpc import *
import subprocess,sys
N='/root/hourfast-nodes/node24/bin/node'; DIR='/root/projects/hourfast/server'; h_=lambda h:int(h*3600000)
def phone(*a,t=120):
    r=subprocess.run([N,'worker.mjs','ada',*map(str,a)],cwd=DIR,capture_output=True,text=True,timeout=t)
    if r.returncode: raise RuntimeError(r.stderr[-400:]+r.stdout[-300:])
    return r.stdout
pjson=lambda *a:json.loads([l for l in phone(*a).splitlines() if l[:1] in '[{'][-1])
inv=lambda n,h:rpc(n,'get_invoice',{'payment_hash':h})['status']; st=lambda n,h:rpc(n,'get_payment',{'payment_hash':h})
loc=lambda n:sum(int(c['local_balance'],16) for c in chans(n) if c['state']['state_name']=='ChannelReady')/1e8
PAY=0.9; FEE=0.03
def lock(h,amt=None):
    amt=amt or round(PAY+FEE,4)
    a=rpc('D','new_invoice',{'amount':S(amt),'currency':'Fibt','payment_hash':h,'hash_algorithm':'sha256','udt_type_script':U,'final_expiry_delta':hex(h_(59)),'expiry':hex(3600)})['invoice_address']
    rpc('E','send_payment',{'invoice':a,'tlc_expiry_limit':hex(h_(64))}); wait(lambda:inv('D',h)=='Received',60,.2)
def desk_pay(i): return rpc('D','send_payment',{'invoice':i,'trampoline_hops':[pk('T')],'tlc_expiry_limit':hex(114000000),'max_fee_amount':S(0.02)})
def collect(h):
    P=st('D',h)['payment_preimage']
    assert hashlib.sha256(bytes.fromhex(P[2:])).hexdigest()==h[2:]
    try: rpc('D','settle_invoice',{'payment_hash':h,'payment_preimage':P})
    except RpcError as e: print('  settle:',e)
    wait(lambda:inv('D',h)=='Paid' and st('E',h)['status']=='Success',60,.2)
def one(off):
    s='t%d'%time.time(); h=pjson('hashes',s,1)[0]; b=(loc('E'),loc('D'),pjson('balance')['own'])
    lock(h); i=pjson('invoice',s,0,PAY)['invoice']          # the phone process has now exited: phone is OFF
    desk_pay(i); t0=time.time(); seen=set()
    while time.time()-t0<off: seen.add(st('D',h)['status']); time.sleep(1)
    before=pjson and inv('D',h); t=time.time(); p=subprocess.Popen([N,'worker.mjs','ada','on','90'],cwd=DIR,stdout=subprocess.PIPE,text=True)
    _,dt=wait(lambda:st('D',h)['status'] in('Success','Failed') and st('D',h)['status'],100,.2); out=p.communicate(timeout=120)[0]
    if st('D',h)['status']!='Success': print('FAILED',st('D',h).get('failed_error'),out[-600:]); return False
    collect(h); time.sleep(2); a=(loc('E'),loc('D'),pjson('balance')['own']); d=[round(x-y,4) for x,y in zip(a,b)]; ok=d[0]==-round(PAY+FEE,4) and d[2]==PAY and d[1]>0
    print('PASS' if ok else 'WRONG',f'phone off {off}s, desk saw {seen}, firm hold {before}; paid {dt:.1f}s after phone on; firm {d[0]} desk {d[1]} ada {d[2]}',h[:14],flush=True); return ok
if __name__=='__main__':
    for off in map(int,sys.argv[1:]): 
        if not one(off): break
