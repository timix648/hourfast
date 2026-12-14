import json,urllib.request,time,os,hashlib
PORT=dict(T=18227,D=18228,E=18229)
U={"code_hash":"0x25c29dc317811a6f6f3985a7a9ebc4838bd388d19d0feeecf0bcd60f6c0975bb","hash_type":"type","args":"0x6ff0537e5c2510e58ecf8c82766d42e8ff281c993a90189b85178ba6ee19cdc000000000"}
class RpcError(Exception): pass
def rpc(n,m,p=None):
    r=urllib.request.Request(f'http://127.0.0.1:{PORT[n]}',json.dumps(dict(id=1,jsonrpc='2.0',method=m,params=[p] if p is not None else [])).encode(),dict({'content-type':'application/json'},**({'authorization':'Bearer '+open('/root/hourfast-nodes/secrets/operator.token').read().strip()} if n=='T' else {})))
    d=json.load(urllib.request.urlopen(r,timeout=60))
    if 'error' in d: raise RpcError(f"{n}.{m}: {d['error'].get('message')} {str(d['error'].get('data',''))[:300]}")
    return d['result']
S=lambda x:hex(round(x*10**8))
pk=lambda n:rpc(n,'node_info')['pubkey']
chans=lambda n,peer=None:rpc(n,'list_channels',{'pubkey':peer} if peer else {})['channels']
def wait(f,t=300,s=1.0):
    a=time.time()
    while time.time()-a<t:
        v=f()
        if v: return v,time.time()-a
        time.sleep(s)
    raise TimeoutError
