# Git local e depósito de candidatos · AstroBR-Smart-Loja

Trabalhe no clone do projeto mesmo se o GitHub Actions estiver sem cota. As etapas abaixo não enviam nada ao GitHub. Use apenas código revisado em máquina de desenvolvimento separada da produção. Instalar pacotes pode exigir acesso à rede, ao cache ou a um registro privado.

## Uso diário

Na raiz, com Git, OpenSSH e Node.js 22 ou superior, rode os mesmos comandos no PowerShell 7 ou no Linux. Use as versões específicas do projeto quando forem mais restritivas.

```sh
node scripts/git-vps/cli.mjs previa
node scripts/git-vps/cli.mjs rapido
node scripts/git-vps/cli.mjs validar
```

- A prévia mostra SHA, destino e etapas, sem abrir conexão. A rotina rápida verifica a área de trabalho e usa as dependências locais.
- A validação exige um clone completo e limpo. Testa o commit em uma cópia temporária, sem remoto de origem e sem reutilizar arquivos locais ignorados. A cópia é descartada. Não é uma sandbox contra scripts maliciosos. Revise dependências e execute em ambiente de desenvolvimento isolado, sem credenciais ou dados reais.
- O [perfil](projeto.json) define o conjunto básico. Sem aplicação ou suíte de testes na base examinada. Defina e valide o perfil ao incluir o primeiro código funcional. Neste perfil, somente documentação e a infraestrutura Git estão autorizadas. O teste de transporte por SSH simulado requer Linux ou WSL.
- Complete as verificações exigidas pelas mudanças e pela política de cada módulo. Quando mudar o código, valide o novo SHA. Não apresente etapas remotas pendentes como aprovadas.

## Configurar uma vez por clone

Primeiro prepare o [receptor Git dedicado](servidor/SERVIDOR.md) em ambiente autorizado e sem automação de publicação. Confirme a identidade do servidor em canal confiável e use o arquivo de configuração do OpenSSH para indicar host, porta e IdentityFile. A chave privada fica no computador, fora do projeto. Um agente SSH pode manter a chave desbloqueada. Substitua a conta e o alias ilustrativos a seguir.

```sh
node scripts/git-vps/cli.mjs configurar git-projeto@alias-ssh
node scripts/git-vps/cli.mjs previa
```

A configuração exige a resposta do comando restrito do servidor e consulta as referências antes de cadastrar o remoto adicional `vps`. O caminho é `/srv/git/AstroBR-Smart-Loja.git`. Não altera `origin`, o upstream, as chaves, o GitHub Actions ou a versão ativa. Recusa divergências e múltiplos destinos. A configuração fica no Git local e pode ser compartilhada por worktrees do mesmo clone.

## Enviar somente quando autorizado

Instale o [Gitleaks](https://github.com/gitleaks/gitleaks) com o subcomando `git` disponível no PATH. O primeiro envio pode incluir todo o histórico alcançável pelo commit. Revise previamente o conteúdo, os dados pessoais e as exceções do scanner. A varredura não garante ausência de dados sensíveis.

```sh
node scripts/git-vps/cli.mjs enviar
node scripts/git-vps/cli.mjs consultar
```

Enviar repete a validação do SHA, verifica o histórico com o scanner e confere o receptor. Só cria `refs/heads/candidatos/<SHA>` e compara o identificador recebido ao local. Não empurra tags ou submódulos. Se houver hook de pré-envio, clone parcial, Git LFS, submódulos ou qualquer falha, revise a pendência. Não desative proteções. Um reenvio do mesmo SHA já recebido faz nova conferência sem criar outra versão.

Em caso de desconexão, execute `node scripts/git-vps/cli.mjs consultar SHA_COMPLETO` antes de repetir. O recibo local de validação ou envio fica no diretório Git indicado pelo comando. Para recuperar sem alterar a aplicação, use em um clone de trabalho `git fetch --no-tags vps refs/heads/candidatos/SHA_COMPLETO`, compare `git rev-parse FETCH_HEAD` ao SHA original e só então crie uma branch de recuperação.

## Evidência e limites

A confirmação atesta o depósito do código. Homologação, publicação, migrações e retorno passam pelo processo do produto e por autorização específica. Em nenhum caso o recebimento substitui os requisitos de revisão e merge. Para suspender o envio, remova apenas o remoto dedicado após conferir as referências locais e revogue a chave pelo fluxo administrativo. Os candidatos no servidor são preservados.

Em Linux ou WSL, os ensaios seguintes usam apenas repositórios temporários. O cliente simula o SSH e o scanner. O servidor testa as regras de recebimento com Git real, como usuário sem privilégios.

```sh
node --test scripts/git-vps/test.mjs
bash scripts/git-vps/servidor/test-server.sh
```
