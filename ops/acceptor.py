"""LSP operator: accept new worker wallets and put $100 of receiving room on our side."""
from rpc import *
seen=set(); end=time.time()+420
while time.time()<end:
    try:
        for c in rpc('T','list_channels',{'only_pending':True})['channels']:
            i=c['channel_id']
            if i in seen: continue
            seen.add(i); print('pending',i[:14],c['state'],int(c['local_balance'],16)/1e8,int(c['remote_balance'],16)/1e8,c.get('pubkey','')[:12],flush=True)
            try: print('accept',rpc('T','accept_channel',{'temporary_channel_id':i,'funding_amount':S(100)}),flush=True)
            except RpcError as e: print('accept failed',e,flush=True)
    except Exception as e: print('loop',e,flush=True)
    time.sleep(1)
