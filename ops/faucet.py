"""Claims the LSP's 500 test dollars from the public SUSD faucet, which allows one claim per address every 12 hours."""
import json,urllib.request
a=[l.split()[1] for l in open('/var/lib/hourfast/addresses.txt') if l.startswith('T ')][0]
r=urllib.request.Request('https://susd.truthixify.dev/api/faucet/drip',json.dumps({'address':a}).encode(),{'content-type':'application/json','user-agent':'curl/8'})
try: print('claimed',json.load(urllib.request.urlopen(r,timeout=90)).get('txHash'))
except urllib.error.HTTPError as e: print('not yet',e.code,e.read()[:160])
