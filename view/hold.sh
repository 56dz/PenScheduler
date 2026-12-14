#!/bin/sh
# HOLD108 PenScheduler 1.0.8. Active only while the user has enabled hold.
D='__DIR__'
cd "$D" || exit 1
umask 077
[ -x boot.sh ] || exit 0
exec 9>hold.lock || exit 1
flock -n 9 || exit 0
stamp() {
    case "$pid" in ''|*[!0-9]*) return 1;; esac
    [ -r /proc/$pid/stat ] || return 1
    read -r line < /proc/$pid/stat || return 1
    case "$line" in "$pid (miniapp) "*) ;; *) return 1;; esac
    set -- $line
    [ "$3" != Z ] && [ -n "${22}" ] || return 1
    current="$pid-${22}"
}
target() {
    fps=$(cat target_fps 2>/dev/null) || return 1
    case "$fps" in 10|20|30|45|48|60) return 0;; *) return 1;; esac
}
active() { [ -x "$D/boot.sh" ] && [ -f "$D/target_fps" ]; }
apply() {
    [ -S /var/run/miniapp-dbg.socket ] || return 1
    target || return 1
    active || return 1
    result=$(curl -s -m 2 --unix-socket /var/run/miniapp-dbg.socket -X POST -H 'Content-Type: application/json' -d "{\"key\":\"max_fps\",\"value\":\"$fps\"}" http://localhost/setRenderConfig) || return 1
    compact=$(printf %s "$result" | tr -d '[:space:]')
    case "$compact" in '{"ret":0}'|'{"ret":0,'*) return 0;; *) return 1;; esac
}
pid=; handled=; misses=0
# The foreground page has already applied its requested setting.
if [ "${1:-}" = 'applied' ]; then
    pid=$(pidof miniapp 2>/dev/null)
    if stamp; then handled=$current; printf '%s 1\n' "$current" > hold.status.new && mv -f hold.status.new hold.status; fi
fi
while active; do
    if ! stamp; then
        pid=$(pidof miniapp 2>/dev/null)
        if ! stamp; then
            misses=$((misses+1)); [ "$misses" -lt 40 ] || exit 1
            sleep 3; continue
        fi
        misses=0
    fi
    if [ "$handled" != "$current" ]; then
        expected=$current; ok=0
        for delay in 1 2 4 8; do
            sleep "$delay"
            active || exit 0
            stamp && [ "$current" = "$expected" ] || break
            if apply; then ok=1; break; fi
        done
        active || exit 0
        if stamp && [ "$current" = "$expected" ]; then
            printf '%s %s\n' "$current" "$ok" > hold.status.new && mv -f hold.status.new hold.status
            handled=$expected
            [ "$ok" = 1 ] || exit 1
        fi
    fi
    sleep 4
done
