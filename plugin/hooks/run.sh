#!/bin/sh
# Starts one hook with node, or does nothing. Usage: run.sh links|exercise|pair|tool
# The checks here run before node starts, so a hook that has nothing to do costs
# a few milliseconds. A machine without node gets silence, never an error.

# `tool` is pair programming before and after every tool call. Node is needed only when
#   - the call names pair programming: a shell line can turn it on,
#   - this session has it on: a saved state file is named after the session, or
#   - a subagent did something while any session has it on: that session labels the edit.
# Every check is a plain text search, so a wrong guess starts node; it never skips it.
tool_has_work() {
  [ ${#input} -lt 65536 ] || return 0 # searching a big input costs more than node
  case "$input" in *pair-programming*) return 0 ;; esac
  [ -n "$CLAUDE_CONFIG_DIR$HOME" ] || return 0
  for file in "${CLAUDE_CONFIG_DIR:-$HOME/.claude}"/teach-ide/pair-programming/sessions/*.json; do
    [ -f "$file" ] || continue
    session=${file##*/}
    case "$input" in *'"agent_id"'* | *"${session%.json}"*) ;; *) continue ;; esac
    state=
    read -r state 2>/dev/null < "$file"
    case "$state" in *'"off":true'*) ;; *) return 0 ;; esac
  done
  return 1
}

start() {
  if command -v node >/dev/null 2>&1; then
    exec node "$1" 2>/dev/null
  fi
  # VS Code's own runtime acts as node when told to, for this one process only.
  [ -x "$TEACH_IDE_NODE" ] || exit 0
  ELECTRON_RUN_AS_NODE=1 exec "$TEACH_IDE_NODE" "$1" 2>/dev/null
}

# A session of Claude Code's daemon can lack the variables; chat-values.mjs then finds saved ones.
fork_has_work() {
  [ -n "$CLAUDE_JOB_DIR" ] || return 1
  for file in "${XDG_CACHE_HOME:-$HOME/.cache}"/teach-ide/chats/*.json; do
    [ -f "$file" ] && return 0
  done
  return 1
}

# The daemon can also have the variable of a grading chat that is not this one.
grading() { [ -n "$TEACH_IDE_GRADER" ] && [ -z "$CLAUDE_JOB_DIR" ]; }

case "$1" in
  links) [ -n "$TEACH_IDE_LINK_BASE" ] || fork_has_work || exit 0; script=links.mjs ;;
  exercise) [ -n "$TEACH_IDE_EXERCISE_DIR$TEACH_IDE_CHAT_NOTE" ] || exit 0; script=exercise-context.mjs ;;
  pair) ! grading || exit 0; script=pair-programming.mjs ;;
  tool) ! grading || exit 0; script=pair-programming.mjs ;;
  *) exit 0 ;;
esac
[ "$1" = tool ] || start "${0%/*}/$script"
input=$(cat)
tool_has_work || exit 0
printf '%s' "$input" | start "${0%/*}/$script"
