#!/bin/sh
# Starts one hook with node, or does nothing. Usage: run.sh links|exercise|pair
# The checks here run before node starts, so a hook that has nothing to do costs
# a few milliseconds. A machine without node gets silence, never an error.
case "$1" in
  links) [ -n "$TEACH_IDE_CHAT" ] && [ -n "$TEACH_IDE_LINK_BASE" ] || exit 0; script=links.mjs ;;
  exercise) [ -n "$TEACH_IDE_EXERCISE_DIR$TEACH_IDE_CHAT_NOTE" ] || exit 0; script=exercise-context.mjs ;;
  pair) [ -z "$TEACH_IDE_GRADER" ] || exit 0; script=pair-programming.mjs ;;
  *) exit 0 ;;
esac
if command -v node >/dev/null 2>&1; then
  exec node "${0%/*}/$script" 2>/dev/null
fi
# VS Code's own runtime acts as node when told to, for this one process only.
[ -x "$TEACH_IDE_NODE" ] || exit 0
ELECTRON_RUN_AS_NODE=1 exec "$TEACH_IDE_NODE" "${0%/*}/$script" 2>/dev/null
