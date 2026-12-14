#!/bin/bash
# Copies the app to /opt/hourfast and restarts only the Hourfast backend. Run as root from the repo.
set -e; cd "$(dirname "$0")/.."
mkdir -p /opt/hourfast
rsync -a --delete server wallet ops /opt/hourfast/
chown -R root:root /opt/hourfast; chmod -R go=rX /opt/hourfast
(cd wallet && node build.mjs /var/www/hourfast/wallet)
cp ops/wallet-test.html /var/www/hourfast/
systemctl restart hourfast-api
