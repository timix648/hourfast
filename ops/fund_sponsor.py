from rpc import *
import subprocess
lock=json.loads(subprocess.check_output(['/root/hourfast-nodes/node24/bin/node','/root/projects/hourfast/server/wallet-key.mjs','sponsor'],stderr=subprocess.DEVNULL).decode().split(' ',1)[1])
p=pk('D'); old={c['channel_id'] for c in chans('E',p)}
rpc('E','open_channel',{'pubkey':p,'funding_amount':S(100),'public':False,'funding_udt_type_script':U})
new,_=wait(lambda:[c for c in chans('E',p) if c['channel_id'] not in old and c['state']['state_name']=='ChannelReady'],240,5); print('open',_)
rpc('E','shutdown_channel',{'channel_id':new[0]['channel_id'],'close_script':lock,'fee_rate':'0x3e8'})
def f():
    q={"script":{**lock},"script_type":"lock","filter":{"script":U}}
    r=urllib.request.Request('https://testnet.ckb.dev/rpc',json.dumps(dict(id=1,jsonrpc='2.0',method='get_cells',params=[q,'asc','0xa'])).encode(),{'content-type':'application/json','user-agent':'curl/8'})
    return [int.from_bytes(bytes.fromhex(o['output_data'][2:34]),'little')/1e8 for o in json.load(urllib.request.urlopen(r,timeout=20))['result']['objects']]
print('sponsor SUSD',wait(f,240,6))
