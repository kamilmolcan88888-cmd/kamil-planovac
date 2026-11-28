#!/usr/bin/env bash
# Read-only inventory of mnxserver before deploying Organizer PRO.
# Changes NOTHING: no installs, no restarts, no network or Docker changes.
#
# Run on the server:   bash server-check.sh > server-check.txt 2>&1
# or from your PC:     ssh <user>@100.102.144.92 'bash -s' < scripts/server-check.sh > server-check.txt 2>&1
# Then send server-check.txt back (check it first – it lists service names, not secrets).

set -u
section() { printf '\n===== %s =====\n' "$1"; }
run() { echo "\$ $*"; "$@" 2>&1 || echo "(command failed or not available)"; }

section "System"
run uname -a
run cat /etc/os-release
run uptime
run nproc
run free -h

section "Disk space"
run df -h -x tmpfs -x devtmpfs -x overlay
run sh -c 'docker system df 2>/dev/null'

section "Listening TCP ports"
if command -v ss >/dev/null; then run ss -tlnp; else run netstat -tlnp; fi

section "Docker"
run docker --version
run docker compose version
run docker ps --format 'table {{.Names}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}'
run docker network ls
run docker volume ls --format '{{.Name}}'
section "Compose projects"
run docker compose ls

section "Cloudflare Tunnel"
run sh -c 'command -v cloudflared && cloudflared --version'
run sh -c 'systemctl is-active cloudflared 2>/dev/null'
run sh -c "docker ps --filter ancestor=cloudflare/cloudflared --format '{{.Names}} {{.Status}}'"

section "Tailscale"
run sh -c 'tailscale status --self=true --peers=false 2>/dev/null'

section "PostgreSQL already present?"
run sh -c "docker ps --format '{{.Names}} {{.Image}}' | grep -i postgres"

section "Firewall (read-only)"
run sh -c 'sudo -n ufw status 2>/dev/null || echo "ufw: no passwordless sudo or not installed"'

echo
echo "Done. Nothing was changed."
