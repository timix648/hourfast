"""Looks after our private test nodes: keeps them connected and refills the firm.
Payments only flow from firm to worker, so the test dollars collect at the LSP. The refill sends them back round,
LSP to desk to firm. It stands in for a firm's bank top-up and is listed as mocked."""
from rpc import *
import sys
P=dict(T=18328,D=18329,E=18330)
def log(*a): print(time.strftime('%T'),*a,flush=True)
def check():
    for a,b in (('D','T'),('E','D')):
        try:
            k=pk(b)
            if not any(p['pubkey']==k for p in rpc(a,'list_peers')['peers']):
                rpc(a,'connect_peer',{'address':f'/ip4/127.0.0.1/tcp/{P[b]}','pubkey':k}); log('reconnected',a,b)
        except Exception as e: log(a,b,str(e)[:100])
def local(a,b): return sum(int(c['local_balance'],16) for c in chans(a,pk(b)) if c['state']['state_name']=='ChannelReady' and c['enabled'])/1e8
def send(a,b,usd):
    P=os.urandom(32).hex(); i=rpc(b,'new_invoice',{'amount':S(usd),'currency':'Fibt','payment_preimage':'0x'+P,'hash_algorithm':'sha256','udt_type_script':U,'expiry':hex(120),'description':'refill'})['invoice_address']
    h=rpc(a,'send_payment',{'invoice':i,'tlc_expiry_limit':hex(25200000)})['payment_hash']
    s,_=wait(lambda:(x:=rpc(a,'get_payment',{'payment_hash':h})['status']) in('Success','Failed') and x,60,.5); log('refill',a,'to',b,usd,s); return s=='Success'
def refill(low=150,aim=220):
    for a,b,back in (('T','D','D'),('D','E','E')): # fill the desk first, then the firm
        have=local(back,a); spare=local(a,b)-40
        if have<low and spare>5: send(a,b,round(min(aim-have,spare),2))
if __name__=='__main__':
    n=0
    while True:
        check()
        if n%20==0 and not os.path.exists('/var/lib/hourfast/pause-refill'):
            try: refill()
            except Exception as e: log('refill',str(e)[:140])
        n+=1
        if '--loop' not in sys.argv: break
        time.sleep(3)
