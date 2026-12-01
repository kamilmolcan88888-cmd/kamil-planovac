#!/usr/bin/env sh
# Self-signed HTTPS certifikát pre domácu WiFi (niektoré prehliadače povolia ovládač/schránku len cez HTTPS).
# Použitie: sh scripts/make-cert.sh && npm start   → https://<IP>:3000 (prehliadač upozorní na certifikát – potvrď "Pokračovať")
set -e
mkdir -p certs
openssl req -x509 -newkey rsa:2048 -nodes -days 825 -keyout certs/key.pem -out certs/cert.pem -subj "/CN=vietnam-strike" \
  -addext "subjectAltName=DNS:localhost,IP:127.0.0.1$(hostname -I 2>/dev/null | tr ' ' '\n' | grep -E '^[0-9.]+$' | sed 's/^/,IP:/' | tr -d '\n')"
echo "Hotovo: certs/key.pem, certs/cert.pem"
