#!/bin/sh
set -eu

PORT="${PORT:-80}"
case "$PORT" in
    ''|*[!0-9]*)
        echo "invalid PORT: $PORT" >&2
        exit 1
        ;;
esac

BACKEND_PORT=8080
if [ "$PORT" = "$BACKEND_PORT" ]; then
    BACKEND_PORT=8081
fi
export BACKEND_PORT

sed -e "s/__PORT__/$PORT/g" \
    -e "s/__BACKEND_PORT__/$BACKEND_PORT/g" \
    /etc/nginx/http.d/default.conf.template > /etc/nginx/http.d/default.conf

exec supervisord -c /etc/supervisord.conf
