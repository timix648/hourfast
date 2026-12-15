#!/bin/bash
# Copies the app to /opt/hourfast and restarts only the Hourfast backend. Run as root from the repo.
set -e; cd "$(dirname "$0")/.."
mkdir -p /opt/hourfast
rsync -a server wallet ops /opt/hourfast/
ln -sfn ../server/node_modules /opt/hourfast/wallet/node_modules  # lets the test phone load the wallet code
chown -R root:root /opt/hourfast; chmod -R go=rX /opt/hourfast
(cd wallet && node build.mjs /var/www/hourfast/wallet)
cp ops/wallet-test.html ops/judge.html ops/wallet-test.js ops/judge.js ops/income.html ops/income.js /var/www/hourfast/
(cd web && npm ci --silent && npm run build) && cp -r web/dist/. /var/www/hourfast/  # the screens; replaces the placeholder index.html
systemctl restart hourfast-api
