from phone_test import *
def unit(n,*a): subprocess.run(['systemctl',*a,f'hourfast-{n}'],check=True,capture_output=True)
def up(n): wait(lambda:alive(n),90,1)
def alive(n):
    try: return rpc(n,'node_info')
    except Exception: return False
def kill(n): subprocess.run(['systemctl','kill','-s','KILL','--kill-whom=main',f'hourfast-{n}'],capture_output=True); time.sleep(3)
def ready(a,b):
    def f():
        try: return all(c['enabled'] and c['state']['state_name']=='ChannelReady' for c in chans(a,pk(b)) )and any(p['pubkey']==pk(b) for p in rpc(a,'list_peers')['peers'])
        except Exception: return False
    wait(f,120,1)
def scen(name,during=lambda:None,after_paid=lambda:None,after=lambda:None,off=10):
    try:
        ready('E','D'); ready('D','T'); s='f%d'%time.time(); h=pjson('hashes',s,1)[0]; b=(loc('E'),loc('D'),pjson('balance')['own']); lock(h); i=pjson('invoice',s,0,PAY)['invoice']
        desk_pay(i); time.sleep(3); during(); time.sleep(off); t=time.time()
        p=subprocess.Popen([N,'worker.mjs','ada','on','120'],cwd=DIR,stdout=subprocess.PIPE,text=True)
        def done():
            try: return st('D',h)['status'] in('Success','Failed') and st('D',h)['status']
            except Exception: return False
        r,dt=wait(done,130,.2); p.communicate(timeout=150)
        if r!='Success': print('FAIL',name,st('D',h).get('failed_error'),flush=True); return
        firm=inv('D',h); after_paid(); up('D'); state=(st('D',h)['status'],inv('D',h))
        try: rpc('D','settle_invoice',{'payment_hash':h,'payment_preimage':st('D',h)['payment_preimage']})
        except RpcError as e: print('  settle said:',str(e)[:120])
        time.sleep(3); off_state=inv('D',h); after(); up('E'); ready('E','D'); wait(lambda:inv('D',h)=='Paid' and st('E',h)['status']=='Success',120,.5); time.sleep(3)
        a=(loc('E'),loc('D'),pjson('balance')['own']); d=[round(x-y,4) for x,y in zip(a,b)]; ok=d[0]==-round(PAY+FEE,4) and d[2]==PAY and d[1]>0
        print('PASS' if ok else 'WRONG',name,f'| off {off}s, paid {dt:.1f}s after phone on | states {firm} {state} {off_state} | firm {d[0]} desk {d[1]} ada {d[2]}',h[:14],flush=True)
    except Exception as e: print('ERROR',name,type(e).__name__,str(e)[:300],flush=True)
def cancel_case():
    s='c%d'%time.time(); H3=pjson('hashes',s,3); b=loc('E')
    for h in H3: lock(h)
    held=round(b-loc('E'),2); t=time.time()
    for h in H3[1:]: rpc('D','cancel_invoice',{'payment_hash':h})
    wait(lambda:all(st('E',h)['status']=='Failed' for h in H3[1:]),60,.2); back=time.time()-t
    i=pjson('invoice',s,0,PAY)['invoice']; desk_pay(i); phone('on',90); wait(lambda:st('D',H3[0])['status']=='Success',60,.2); collect(H3[0]); time.sleep(2)
    d=round(loc('E')-b,2); print('PASS' if d==-24.72 else 'WRONG',f'late cancel: 3 blocks set aside, 2 returned in {back:.1f}s, first block paid; firm {d}',flush=True)
def restartE(): subprocess.run(['./start.sh','E'],check=True); up('E')
if __name__=='__main__':
    if 'cancel' in sys.argv: cancel_case()
    if 'desk' in sys.argv: scen('desk crashes after paying, before collecting',after_paid=lambda:kill('D'))
    scen('firm offline while worker is paid',during=lambda:unit('E','stop'),after=restartE)
    scen('LSP crashes while the pay waits for the phone',during=lambda:(kill('T'),up('T')),off=25)
    scen('phone off for 10 minutes',off=600)
    print('END',flush=True)
