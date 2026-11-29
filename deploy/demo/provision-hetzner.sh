#!/usr/bin/env bash
# Run this ON the Ubuntu VM after it exists. It does not create the server.
# Create a Hetzner CPX32 (Ubuntu 24.04) with your SSH key, and open 22, 80, 443
# on the Hetzner Cloud firewall before running:
#   ssh root@<ip> 'bash -s' < deploy/demo/provision-hetzner.sh
set -euo pipefail

if [[ "$(id -u)" -ne 0 ]]; then
  printf 'provision: run as root\n' >&2
  exit 1
fi

export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq ca-certificates curl git ufw docker.io docker-compose-v2
systemctl enable --now docker

if ! swapon --show | grep -q '/swapfile'; then
  fallocate -l 4G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  grep -q '/swapfile' /etc/fstab || printf '/swapfile none swap sw 0 0\n' >> /etc/fstab
fi

ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

if [[ ! -f /opt/demo/docker-compose.demo.yml ]]; then
  rm -rf /opt/demo
  git clone --depth 1 https://github.com/ronit22203/clinical-trials-matching-platform.git /opt/demo
fi

install -d -m 0755 /opt/demo/data/qdrant /opt/demo/data/neo4j /opt/demo/data/models \
  /opt/demo/data/artifacts /opt/demo/data/pdfs /opt/demo/data/demo-snapshots

printf '\nVM packages are ready in /opt/demo.\n'
printf 'Next, on your laptop, copy .env, secrets.env, and the snapshot tarball here.\n'
printf 'Do not start the stack until demo.ronitsaxena.in points at this machine.\n'
