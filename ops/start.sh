#!/bin/bash
# Start Hourfast's private test nodes. They always yield to everything else on this server.
for n in ${@:-T D E}; do
  systemctl is-active -q hourfast-$n || { systemctl reset-failed hourfast-$n 2>/dev/null; systemd-run -q --unit=hourfast-$n -p MemoryMax=400M -p CPUQuota=50% -p CPUWeight=10 -p IOWeight=10 -p Nice=15 -p OOMScoreAdjust=1000 -p EnvironmentFile=/root/hourfast-nodes/node.env -p WorkingDirectory=/root/hourfast-nodes/$n -p Restart=on-failure -p RestartSec=10 /root/hourfast-nodes/bin/fnn -c /root/hourfast-nodes/$n/config.yml -d /root/hourfast-nodes/$n; }
done
