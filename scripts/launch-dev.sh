#!/bin/bash
exec /bin/bash --noprofile --norc "$(cd "$(dirname "$0")" && pwd)/launch-app.sh" "$@"
