"""Lists money held for shifts that no longer exist in the database. --return gives it back to the firm."""
from rpc import *
import sqlite3,sys
known=set()
for (b,) in sqlite3.connect('file:/var/lib/hourfast/hourfast.db?mode=ro',uri=True).execute('SELECT body FROM shifts'):
    s=json.loads(b); known|={x['hash'] for x in s['blocks']+([s['trip']] if 'trip' in s else [])}
tot=0; after=None; n=0
while True:
    q={'limit':hex(100)}
    if after: q['after']=after
    r=rpc('E','list_payments',q); ps=r['payments']
    for p in ps:
        n+=1
        if p['status'] not in('Inflight','Created') or p['payment_hash'] in known: continue
        h=p['payment_hash']; i=rpc('D','get_invoice',{'payment_hash':h}); 
        try: out=rpc('D','get_payment',{'payment_hash':h})['status']
        except RpcError: out=None
        amt=int(rpc('D','parse_invoice',{'invoice':i['invoice_address']})['invoice']['amount'],16)/1e8; tot+=amt; print(h[:14],i['status'],'worker payment:',out,amt)
        if '--return' in sys.argv and out is None and i['status']=='Received': rpc('D','cancel_invoice',{'payment_hash':h})
    if len(ps)<100: break
    after=r.get('last_cursor')
    if not after: break
print('payments',n,'orphaned',round(tot,2)); time.sleep(4)
for a,b in(('E','D'),('D','E'),('D','T')):
    for c in chans(a,pk(b)): print(a,b,{k:(int(v,16)/1e8 if isinstance(v,str) and v.startswith('0x') and 'balance' in k else None) for k,v in c.items() if 'balance' in k},'pending',len(c.get('pending_tlcs') or []))
