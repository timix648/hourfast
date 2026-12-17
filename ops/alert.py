"""Hourfast watch: every 2 minutes, checks the parts judges depend on and messages the owner's Telegram when
something changes. Silent while all is well; repeats an unresolved problem every 2 hours. Runs as root only to
read the Telegram bot's settings; it changes nothing."""
import json, os, subprocess, sys, time, urllib.request
sys.path.insert(0, '/opt/hourfast/ops')
STATE = '/var/lib/hourfast-alert/state.json'
URL = 'https://hourfast.tech'
BACKUP = os.environ.get('HOURFAST_BACKUP', '')  # an optional second address, set in the service's environment
UNITS = ['hourfast-T', 'hourfast-D', 'hourfast-E', 'hourfast-links', 'hourfast-api']

def get(url, t=12):
    with urllib.request.urlopen(urllib.request.Request(url, headers={'user-agent': 'hourfast-watch'}), timeout=t) as r:
        return json.load(r)

def checks():
    bad = {}
    for u in UNITS:
        if subprocess.run(['systemctl', 'is-active', '-q', u]).returncode:
            bad['unit ' + u] = f'{u} is not running'
    try:
        s = get(URL + '/api/proof/summary')
        bad.update({'review': f"{s['review']} payment(s) marked for review"} if s.get('review', 0) > 1 else {})
    except Exception as e:
        bad['site'] = f'The public site does not answer: {str(e)[:80]}'
    try:
        if BACKUP: get(BACKUP + '/api/proof/summary')
    except Exception as e:
        bad['backup site'] = f'The backup address does not answer: {str(e)[:80]}'
    try:
        from links import local
        if local('E', 'D') < 40: bad['firm'] = f"The demo firm has only ${local('E', 'D'):.0f} left"
        if local('D', 'T') < 40: bad['desk'] = f"The desk can pay out only ${local('D', 'T'):.0f}"
    except Exception as e:
        bad['nodes'] = f'Cannot read the nodes: {str(e)[:80]}'
    try:
        from rpc import U
        args = '0x5d74def263cf6a82b3b9cd0e1eb36018c0732bb6'
        q = {'script': {'code_hash': '0x9bd7e06f3ecf4be0f2fcd2188b23f1b9fcc88e5d4b65a8637b17723bbda3cce8', 'hash_type': 'type', 'args': args}, 'script_type': 'lock', 'filter': {'script': U}}
        r = urllib.request.Request('https://testnet.ckb.dev/rpc', json.dumps(dict(id=1, jsonrpc='2.0', method='get_cells', params=[q, 'asc', '0x32'])).encode(), {'content-type': 'application/json', 'user-agent': 'hourfast-watch'})
        left = sum(int.from_bytes(bytes.fromhex(o['output_data'][2:34]), 'little') for o in json.load(urllib.request.urlopen(r, timeout=15))['result']['objects']) / 1e8
        if left < 60: bad['wallets'] = f'Test dollars for new wallets are low: ${left:.0f} (about {int(left // 30)} more wallets)'
    except Exception:
        pass
    return bad

def send(text):
    env = dict(l.strip().split('=', 1) for l in open('/opt/opportunity-hunter/.env') if '=' in l and not l.startswith('#'))
    g = lambda k: env[k].strip('"\'')
    data = urllib.parse.urlencode({'chat_id': g('TELEGRAM_CHAT_ID'), 'text': text}).encode()
    urllib.request.urlopen('https://api.telegram.org/bot%s/sendMessage' % g('TELEGRAM_BOT_TOKEN'), data, timeout=20)

if __name__ == '__main__':
    import urllib.parse
    os.makedirs(os.path.dirname(STATE), exist_ok=True)
    old = json.load(open(STATE)) if os.path.exists(STATE) else {'bad': {}, 'sent': 0}
    bad, now = checks(), time.time()
    # a restart during a deploy takes a few seconds: only report the site or a stopped part if it is still wrong 2 minutes later
    flaky = {k for k in bad if k == 'site' or k.startswith('unit ')}
    pending = {k for k in flaky if k not in old.get('pending', [])} - set(old['bad'])
    for k in pending: bad.pop(k)
    new = {k: v for k, v in bad.items() if k not in old['bad']}
    fixed = [old['bad'][k] for k in old['bad'] if k not in bad]
    msg = []
    if new or (bad and now - old['sent'] > 7200): msg.append('Hourfast needs attention:\n- ' + '\n- '.join(bad.values()))
    if fixed: msg.append('Hourfast fixed itself:\n- ' + '\n- '.join(fixed))
    if msg and '--dry' not in sys.argv:
        send('\n\n'.join(msg)); old['sent'] = now
    print('\n\n'.join(msg) or 'all well', file=sys.stderr)
    if '--dry' not in sys.argv: json.dump({'bad': bad, 'sent': old['sent'], 'pending': sorted(pending)}, open(STATE, 'w'))
