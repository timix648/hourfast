"""Keeps our private nodes connected to each other. Runs one check, or loops with --loop."""
from rpc import *
import sys
P=dict(T=18328,D=18329,E=18330)
def check():
    for a,b in (('D','T'),('E','D')):
        try:
            k=pk(b)
            if not any(p['pubkey']==k for p in rpc(a,'list_peers')['peers']):
                rpc(a,'connect_peer',{'address':f'/ip4/127.0.0.1/tcp/{P[b]}','pubkey':k}); print(time.strftime('%T'),'reconnected',a,b,flush=True)
        except Exception as e: print(time.strftime('%T'),a,b,str(e)[:100],flush=True)
if __name__=='__main__':
    while True:
        check()
        if '--loop' not in sys.argv: break
        time.sleep(3)
