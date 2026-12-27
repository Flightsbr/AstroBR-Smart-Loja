#!/usr/bin/env bash
# Executar como a conta de recebimento, antes de habilitar sua chave SSH.
set -euo pipefail
umask 077
export LC_ALL=C
base=/srv/git
fail() { printf '%s\n' "$*" >&2; exit 1; }
[[ $EUID != 0 ]] || fail "Use a conta Git exclusiva do projeto."
[[ ( $# == 1 || ( $# == 2 && $2 == --check ) ) && $1 =~ ^[A-Za-z0-9][A-Za-z0-9-]*$ ]] || fail "Uso: bash prepare.sh NomeDoRepositorio"
for var in "${!GIT_@}"; do unset "$var"; done
export GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null
src=$(cd -- "$(dirname -- "$0")" && pwd -P)
repo=$base/$1.git
[[ -d $repo && -O $repo && $(realpath -e -- "$repo") == "$repo" && $(stat -c %a "$repo") == 700 ]] ||
    fail "Prepare antes o diretório privado do projeto, sem links, modo 0700 e com o proprietário correto."
[[ -f $src/pre-receive && ! -L $src/pre-receive ]] || fail "Hook de recebimento ausente."
sh -n "$src/pre-receive"
exec 9<"$repo"
flock -n 9 || fail "Preparação já em curso."
shopt -s nullglob dotglob
entries=("$repo"/*)
# Gere uma referência limpa para conferir a configuração em cada execução.
model=$(mktemp -d /tmp/git-vps.XXXXXXXX)
trap 'rm -rf -- "$model"' EXIT
git init -q --bare --template= --initial-branch=recebimento --object-format=sha1 "$model"
git -C "$model" config --local core.hooksPath hooks
git -C "$model" config --local receive.denyDeletes true
git -C "$model" config --local receive.denyNonFastForwards true
git -C "$model" config --local receive.fsckObjects true
git -C "$model" config --local astrobr.receiver "$1"
mkdir -p "$model/hooks"
install -m 700 "$src/pre-receive" "$model/hooks/pre-receive"
if ((${#entries[@]} == 0)); then
    [[ $# == 1 ]] || fail "O receptor ainda não foi preparado."
    # HEAD por último. Uma interrupção exige inspeção, nunca reinicialização.
    for item in "$model"/*; do
        [[ $item == "$model/HEAD" ]] || cp -a -- "$item" "$repo/"
    done
    cp -a -- "$model/HEAD" "$repo/"
fi
for item in HEAD config hooks/pre-receive; do
    [[ -f $repo/$item && ! -L $repo/$item ]] && cmp -s "$model/$item" "$repo/$item" ||
        fail "Destino desconhecido ou configuração divergente. Nenhum arquivo foi substituído."
done
for item in hooks objects refs; do
    [[ -d $repo/$item && ! -L $repo/$item ]] || fail "Estrutura de recebimento inválida."
done
hooks=("$repo/hooks"/*)
[[ ${#hooks[@]} == 1 && -x $repo/hooks/pre-receive ]] || fail "Hooks inesperados ou inativos."
[[ $(git -C "$repo" rev-parse --is-bare-repository) == true ]] || fail "Destino não é bare."
git -C "$repo" for-each-ref --format='%(refname) %(objectname) %(objecttype)' |
    while read -r ref oid type; do
        [[ $ref == "refs/heads/candidatos/$oid" && $type == commit ]] || fail "Referência inesperada."
    done
printf 'Recebimento Git verificado em %s\n' "$repo"
