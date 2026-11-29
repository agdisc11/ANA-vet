#!/bin/sh
# La app y el respaldo leen DB_USER / DB_PASS / DB_NAME del grupo de
# variables "vaivet-db" de Render. La imagen oficial de MySQL espera
# MYSQL_*: aquí se traducen para que la contraseña viva en un solo lugar.
export MYSQL_DATABASE="${MYSQL_DATABASE:-$DB_NAME}"
export MYSQL_USER="${MYSQL_USER:-$DB_USER}"
export MYSQL_PASSWORD="${MYSQL_PASSWORD:-$DB_PASS}"
exec docker-entrypoint.sh "$@"
