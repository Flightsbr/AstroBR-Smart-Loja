# AstroBR-Smart-Loja

Use Git local em branches de trabalho. Preserve `origin` e valide cada commit localmente mesmo com o GitHub Actions indisponível. Reserve o remoto SSH `vps` para candidatos imutáveis, sem publicação automática. Mantenha revisões e aprovações específicas por ambiente.

## Git local e envio à VPS

- Trabalhe em branch própria, preserve alterações alheias e faça commits locais por tarefa. Se o GitHub Actions estiver indisponível ou sem cota, prossiga com as etapas independentes. Registre verificações pendentes e mantenha as exigências de revisão, integração e liberação.
- Siga [o guia de envio](scripts/git-vps/README.md). Use `node scripts/git-vps/cli.mjs rapido` durante o trabalho e `node scripts/git-vps/cli.mjs validar` para o perfil do commit. Complete as verificações específicas dos módulos afetados. Validação local não comprova aprovação remota.
- Preserve `origin`. Confira o destino de `vps` com `node scripts/git-vps/cli.mjs previa`. Só com envio autorizado, use `node scripts/git-vps/cli.mjs enviar` para depositar o SHA validado no repositório privado de AstroBR-Smart-Loja. Verifique o recibo. Nunca envie segredos, force o push ou publique por hook.
- Informe separadamente o que foi testado, recebido, homologado e publicado. O depósito não autoriza merge, migração, troca de versão, alteração de produção ou de credenciais.
