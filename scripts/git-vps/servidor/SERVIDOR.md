# Recebimento Git na VPS

Cada projeto usa uma conta de sistema dedicada e um repositório bare privado. O servidor aceita apenas novos commits em `refs/heads/candidatos/<SHA>`. Nenhuma etapa instala serviços, modifica o diretório da aplicação ou publica o código.

## Preparar uma vez

Use um destino autorizado fora da produção. Confira espaço livre e a classificação do histórico antes do primeiro envio. Requisitos para o servidor Linux incluem Bash, Git ≥ 2.29, GNU coreutils, cmp, flock e OpenSSH. O formato de objetos do projeto deve ser SHA-1. Em um laboratório local com usuário sem privilégios, execute `bash test-server.sh` para testar sem rede.

1. O administrador deve reservar uma conta Git por projeto, com senha bloqueada, sem sudo, sem grupos da aplicação e sem acesso a Docker, bancos ou segredos. Use uma conta compatível com comando SSH forçado. Mantenha a autenticação por chave desativada até concluir a preparação.
2. Prepare `/srv/git` sob controle do administrador. Reserve um diretório vazio `/srv/git/AstroBR-Smart-Loja.git` pertencente à conta Git do projeto, modo 0700. Não altere permissões de repositórios existentes. Instale uma cópia revisada destes scripts fora do repositório, com leitura para a conta Git e escrita exclusiva do administrador.
3. Rode o instalador pela sessão administrativa. Exemplo com conta e caminho ilustrativos, a substituir pelos valores aprovados.

```bash
sudo -u git-projeto -- bash /opt/git-vps/servidor/prepare.sh AstroBR-Smart-Loja
```

O instalador cria o receptor somente no diretório vazio. Se já estiver configurado, confere estrutura, configuração, hook e referências. Em caso de divergência, investigue o destino sem o reinicializar. O hook exige o nome completo do objeto commit, impede exclusões, alterações e outras referências. Um candidato deve sempre ser consultado pela referência completa. Não há branch padrão com código ativo.

## Restringir a chave de envio

O administrador instala o diretório revisado em `/opt/git-vps/servidor` e garante que a conta de recebimento não possa modificar scripts ou chaves autorizadas. Configure a chave pública com o comando forçado abaixo, ajustando o nome do projeto. Não conceda shell interativo, senha ou acesso por outras chaves. Use uma conta com shell compatível com a execução do comando forçado.

```text
restrict,command="/opt/git-vps/servidor/receber.sh AstroBR-Smart-Loja" ssh-ed25519 CHAVE_PUBLICA_DO_OPERADOR
```

O comando confere a instalação antes de cada operação. Ele só aceita a consulta `astrobr-vps-check` e os comandos Git de leitura ou recebimento no caminho exato do projeto. Requer Git, Bash e ferramentas GNU em `/usr/bin` ou `/bin`. Não execute o script de provisionamento em produção.

Após validar a identidade do host por canal confiável, aponte o cliente para `git-projeto@alias-ssh:/srv/git/AstroBR-Smart-Loja.git`. A chave privada permanece no computador do operador. Verifique o primeiro envio com `git ls-remote --refs vps` e compare o SHA. Para suspender o acesso, o administrador pode revogar a chave dedicada sem remover o repositório. Planeje a retenção dos candidatos e o acompanhamento de espaço livre fora do fluxo de envio.
