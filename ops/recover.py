"""What the desk does after a restart: find workers it has paid and collect from the firm."""
from rpc import *
n=0
for p in rpc('D','list_payments',{'limit':hex(50)})['payments']:
    h=p['payment_hash']
    if p['status']!='Success': continue
    try: s=rpc('D','get_invoice',{'payment_hash':h})['status']
    except RpcError: continue
    if s=='Received':
        rpc('D','settle_invoice',{'payment_hash':h,'payment_preimage':rpc('D','get_payment',{'payment_hash':h})['payment_preimage']}); time.sleep(2); n+=1
        print('collected after restart',h[:14],rpc('D','get_invoice',{'payment_hash':h})['status'],'firm payment',rpc('E','get_payment',{'payment_hash':h})['status'])
print('collected',n)
