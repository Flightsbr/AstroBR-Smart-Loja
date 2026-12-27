#!/usr/bin/env bash
# O administrador fixa o nome em authorized_keys e instala esta pasta fora do bare.
set -euo pipefail
export PATH=/usr/bin:/bin
umask 077
[[ $EUID != 0 && $# == 1 && $1 =~ ^[A-Za-z0-9][A-Za-z0-9-]*$ ]] || exit 1
for var in "${!GIT_@}"; do unset "$var"; done
export GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null
here=$(cd -- "$(dirname -- "$0")" && pwd -P)
repo=/srv/git/$1.git
case "${SSH_ORIGINAL_COMMAND:-}" in
    "astrobr-vps-check"|"git-upload-pack '$repo'"|"git-receive-pack '$repo'") ;;
    *) exit 1 ;;
esac
bash "$here/prepare.sh" "$1" --check >/dev/null
case "$SSH_ORIGINAL_COMMAND" in
    "astrobr-vps-check") printf 'git-vps/1 %s\n' "$1" ;;
    "git-upload-pack '$repo'") exec git upload-pack "$repo" ;;
    "git-receive-pack '$repo'") exec git receive-pack "$repo" ;;
    *) exit 1 ;;
esac
