#!/usr/bin/env bash
set -euo pipefail
umask 077
[[ $EUID != 0 ]] || { echo 'Execute o teste com usuário sem privilégios.' >&2; exit 1; }
for var in "${!GIT_@}"; do unset "$var"; done
export GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null GIT_ALLOW_PROTOCOL=file
src=$(cd -- "$(dirname -- "$0")" && pwd -P)
tmp=$(mktemp -d /tmp/test-git-vps.XXXXXXXX)
trap 'rm -rf -- "$tmp"' EXIT
cd "$tmp"
# Só a cópia descartável do instalador recebe o caminho do laboratório.
sed "s|^base=/srv/git$|base=$tmp|" "$src/prepare.sh" > prepare.sh
grep -Fxq "base=$tmp" prepare.sh
cp "$src/pre-receive" .
deny() {
    if "$@" >"$tmp/negativo.log" 2>&1; then
        echo "Aceitação inesperada em $1 $2" >&2
        exit 1
    fi
}
project=AstroBR-Teste-
repo=$tmp/$project.git
mkdir -m 700 "$repo"
deny bash prepare.sh '../invalido'
deny bash prepare.sh 'SemPasta'
ln -s "$repo" Link.git
deny bash prepare.sh Link
touch "$repo/.desconhecido"
deny bash prepare.sh "$project"
[[ -e $repo/.desconhecido && ! -e $repo/HEAD ]]
rm "$repo/.desconhecido"
sed "s|^repo=/srv/git/|repo=$tmp/|" "$src/receber.sh" > receber.sh
grep -Fq "repo=$tmp/" receber.sh
deny bash prepare.sh "$project" --check
deny env SSH_ORIGINAL_COMMAND=astrobr-vps-check bash receber.sh "$project"
bash prepare.sh "$project"
bash prepare.sh "$project"
[[ $(SSH_ORIGINAL_COMMAND=astrobr-vps-check bash receber.sh "$project") == "git-vps/1 $project" ]]
deny env SSH_ORIGINAL_COMMAND="git-upload-pack '/outro.git'" bash receber.sh "$project"
deny env SSH_ORIGINAL_COMMAND="sh" bash receber.sh "$project"
git init -q --template= -b trabalho client
cd client
git config user.name 'Laboratório'
git config user.email 'teste@example.invalid'
git commit -qm inicial --allow-empty
sha=$(git rev-parse HEAD)
ref=refs/heads/candidatos/$sha
git remote add vps "$repo"
git push -q vps "$sha:$ref"
git push -q vps "$sha:$ref"
[[ $(git ls-remote --refs vps) == "$sha"$'\t'"$ref" ]]
git commit -qm segundo --allow-empty
next=$(git rev-parse HEAD)
deny git push vps "HEAD:$ref"
deny git push vps ":$ref"
deny git push vps "HEAD:refs/heads/main"
deny git push vps "HEAD:refs/tags/teste"
deny git push vps "HEAD:refs/heads/candidatos/${next:0:12}"
deny git push vps "HEAD:refs/heads/candidatos/$next" "HEAD:refs/heads/outro"
[[ $(git ls-remote --refs vps) == "$sha"$'\t'"$ref" ]]
git push -q vps "HEAD:refs/heads/candidatos/$next"
git clone -q -b "candidatos/$sha" "$repo" ../restaurado
[[ $(git -C ../restaurado rev-parse HEAD) == "$sha" ]]
cd ..
bash prepare.sh "$project"
touch "$repo/hooks/post-receive"
deny bash prepare.sh "$project"
[[ -f $repo/hooks/post-receive ]]
rm "$repo/hooks/post-receive"
git -C "$repo" config core.hooksPath outro
deny bash prepare.sh "$project"
[[ $(git -C "$repo" config core.hooksPath) == outro ]]
echo 'OK. Repositório, hooks, candidatos, rejeições e recuperação conferidos localmente.'
