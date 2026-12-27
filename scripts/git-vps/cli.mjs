import { spawnSync } from "node:child_process";
import {
  readFileSync,
  mkdtempSync,
  rmSync,
  realpathSync,
  existsSync,
  writeFileSync,
} from "node:fs";
import { join, resolve, dirname } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const dir = dirname(fileURLToPath(import.meta.url));
const root = realpathSync(resolve(dir, "../.."));
const project = JSON.parse(readFileSync(join(dir, "projeto.json"), "utf8"));
const [action, arg, ...others] = process.argv.slice(2);
const localEnv = Object.fromEntries(
  Object.entries(process.env).filter(([k]) =>
    /^(PATH|HOME|USER|LOGNAME|USERPROFILE|HOMEDRIVE|HOMEPATH|SYSTEMROOT|WINDIR|TEMP|TMP|TMPDIR|APPDATA|LOCALAPPDATA|COMSPEC|PATHEXT|LANG|LC_ALL|PNPM_HOME|SSH_AUTH_SOCK)$/i.test(
      k,
    ),
  ),
);
const gitEnv = {
  ...localEnv,
  GIT_TERMINAL_PROMPT: "0",
  GIT_NO_REPLACE_OBJECTS: "1",
  GIT_NO_LAZY_FETCH: "1",
  GIT_SSH_COMMAND:
    "ssh -o BatchMode=yes -o StrictHostKeyChecking=yes -o IdentitiesOnly=yes -o ForwardAgent=no -o ClearAllForwardings=yes -o ConnectTimeout=15",
};
function requireTrue(ok, msg) {
  if (!ok) throw new Error(msg);
}
function run(
  cmd,
  args,
  { cwd = root, env = gitEnv, show = false, allow = [], timeout = 120000 } = {},
) {
  const r = spawnSync(cmd, args, {
    cwd,
    env,
    encoding: "utf8",
    stdio: show ? ["ignore", "inherit", "inherit"] : "pipe",
    timeout,
    maxBuffer: 32 * 1024 * 1024,
  });
  requireTrue(
    !r.error && !r.signal && (r.status === 0 || allow.includes(r.status)),
    cmd +
      " " +
      args[0] +
      " falhou (" +
      (r.error?.code || r.signal || r.status) +
      ").",
  );
  return r.stdout?.trimEnd() || "";
}
const git = (...args) => run("git", args);
const config = (key) =>
  run("git", ["config", "--get-all", key], { allow: [1] });
const head = () => git("rev-parse", "--verify", "HEAD^{commit}");
const isSha = (s) => /^[a-f0-9]{40}$/.test(s);
const target = (user) => {
  requireTrue(
    /^[a-z_][a-z0-9_-]*@[A-Za-z0-9][A-Za-z0-9.-]*$/.test(user) &&
      !user.startsWith("root@"),
    "Informe conta-git@alias-ssh sem senha, porta ou caminho.",
  );
  return user + ":/srv/git/" + project.name + ".git";
};
const remoteExists = () => git("remote").split("\n").includes("vps");
function inspect(url) {
  requireTrue(
    git("ls-remote", "--get-url", url) === url,
    "Há uma reescrita de endereço Git.",
  );
  if (remoteExists()) {
    for (const opt of [[], ["--push"]]) {
      requireTrue(
        git("remote", "get-url", "--all", ...opt, "vps") === url,
        "Destino vps divergente ou múltiplo.",
      );
    }
  }
  for (const k of [
    "mirror",
    "push",
    "pushurl",
    "receivepack",
    "uploadpack",
    "proxy",
    "vcs",
  ]) {
    requireTrue(
      !config("remote.vps." + k),
      "Revise remote.vps." + k + " antes de continuar.",
    );
  }
  requireTrue(!config("push.pushOption"), "Revise as opções extras de push.");
}
function confirmed() {
  const user = config("astrobr.vpsAccount");
  requireTrue(
    user && remoteExists(),
    "Execute configurar com a conta e o host confirmados.",
  );
  const url = target(user);
  inspect(url);
  return url;
}
function transport(args, options = {}) {
  return run("git", args, {
    ...options,
    timeout: 900000,
    env: { ...gitEnv, GIT_ALLOW_PROTOCOL: "ssh" },
  });
}
function checkRefs(data) {
  for (const line of data.split("\n").filter(Boolean)) {
    const [oid, ref] = line.split("\t");
    requireTrue(
      isSha(oid) && ref === "refs/heads/candidatos/" + oid,
      "Destino não exclusivo para candidatos.",
    );
  }
}
function receiver(user) {
  const answer = run("ssh", [
    ...gitEnv.GIT_SSH_COMMAND.split(" ").slice(1),
    user,
    "astrobr-vps-check",
  ]);
  requireTrue(
    answer === "git-vps/1 " + project.name,
    "O servidor não confirmou o receptor privado deste projeto.",
  );
}
function preventRelay() {
  const hook = resolve(root, git("rev-parse", "--git-path", "hooks/pre-push"));
  const configured = run(
    "git",
    ["config", "--get-regexp", "^hook[.].*[.]event$", "^pre-push$"],
    { allow: [1] },
  );
  requireTrue(
    !existsSync(hook) && !configured,
    "Há um hook de pré-envio. Revise o fluxo num clone dedicado, preservando as políticas do projeto.",
  );
}
function setup() {
  const url = target(arg || "");
  const known = config("astrobr.vpsAccount");
  requireTrue(
    !known || known === arg,
    "Já existe outra conta aprovada neste clone.",
  );
  inspect(url);
  receiver(arg);
  checkRefs(transport(["ls-remote", "--refs", url]));
  if (!remoteExists()) git("remote", "add", "vps", url);
  git("config", "--local", "remote.vps.skipDefaultUpdate", "true");
  git("config", "--local", "astrobr.vpsAccount", arg);
  console.log("Destino conferido", confirmed());
}
function clean() {
  requireTrue(
    !git("status", "--porcelain=v1", "--untracked-files=normal"),
    "Há mudanças locais. Separe o trabalho e confirme o commit a validar.",
  );
}
function executeStep([folder, cmd, ...args], base, env) {
  const cwd = resolve(base, folder);
  requireTrue(
    ["node", "npm", "pnpm"].includes(cmd) &&
      !folder.split(/[\\/]/).includes("..") &&
      /^[a-zA-Z0-9_./-]+$/.test(folder) &&
      !folder.startsWith("/"),
    "Etapa inválida no perfil.",
  );
  console.log(folder, cmd, ...args);
  const settings = { cwd, env, show: true, timeout: 1800000 };
  if (process.platform === "win32" && cmd !== "node") {
    requireTrue(
      args.every((s) => /^[A-Za-z0-9_@=.:/,*-]+$/.test(s)),
      "Argumento não permitido no Windows.",
    );
    run(
      "cmd.exe",
      ["/d", "/s", "/c", cmd + ".cmd " + args.join(" ")],
      settings,
    );
  } else run(cmd === "node" ? process.execPath : cmd, args, settings);
}
function validate(sha, send) {
  clean();
  requireTrue(
    git("rev-parse", "--is-shallow-repository") === "false",
    "Use uma cópia com o histórico completo.",
  );
  requireTrue(
    !config("extensions.partialClone") && !config("remote.origin.promisor"),
    "Use um clone local completo.",
  );
  const temp = mkdtempSync(join(tmpdir(), "candidato-"));
  const copy = join(temp, "fonte");
  const steps = project.full;
  const env = {
    ...localEnv,
    CI: "true",
    NODE_ENV: "test",
    GIT_TERMINAL_PROMPT: "0",
    GIT_NO_REPLACE_OBJECTS: "1",
    GIT_LFS_SKIP_SMUDGE: "1",
  };
  delete env.SSH_AUTH_SOCK;
  try {
    const isolate = {
      ...env,
      GIT_CONFIG_GLOBAL: process.platform === "win32" ? "NUL" : "/dev/null",
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_ALLOW_PROTOCOL: "file",
    };
    run(
      "git",
      [
        "clone",
        "--quiet",
        "--no-local",
        "--no-checkout",
        "--no-tags",
        "--template=",
        "--",
        root,
        copy,
      ],
      { cwd: temp, env: isolate, timeout: 900000 },
    );
    const at = (...args) => run("git", args, { cwd: copy, env: isolate });
    at("checkout", "-q", "--detach", sha);
    at("remote", "remove", "origin");
    requireTrue(
      at("rev-parse", "HEAD") === sha,
      "Cópia do commit não confere.",
    );
    requireTrue(
      !existsSync(join(copy, ".gitmodules")) &&
        !/^160000 /m.test(at("ls-files", "--stage")),
      "Submódulos exigem entrega própria.",
    );
    const pointers = run(
      "git",
      [
        "grep",
        "--cached",
        "-Il",
        "-F",
        "version https://git-lfs." + "github.com/spec/v1",
        "--",
      ],
      { cwd: copy, env: isolate, allow: [1] },
    );
    requireTrue(
      !pointers,
      "Confira objetos do Git LFS antes da transferência.",
    );
    if (send) {
      console.log("Verificando o histórico com Gitleaks…");
      run(
        "gitleaks",
        ["git", "--redact", "--no-banner", "--log-opts=" + sha, "."],
        { cwd: copy, env: isolate, timeout: 1200000, show: true },
      );
    }
    if (project.docker) {
      const endpoint = run(
        "docker",
        ["context", "inspect", "--format", "{{.Endpoints.docker.Host}}"],
        { cwd: copy, env },
      );
      requireTrue(
        /^(unix:\/\/\/|npipe:\/\/)/.test(endpoint),
        "Use Docker local.",
      );
      env.ASTROBR_HOMOLOGATION_OUTPUT = join(temp, "resultado");
      env.ASTROBR_HOMOLOGATION_REVISION = sha;
    }
    if (project.docsOnly) {
      const files = at("ls-files", "-z").split("\0").filter(Boolean);
      requireTrue(
        files.every(
          (file) =>
            file.startsWith("scripts/git-vps/") ||
            file === ".gitignore" ||
            file.endsWith(".md"),
        ),
        "Há código fora da infraestrutura de entrega. Atualize o perfil para a nova aplicação.",
      );
    }
    for (const step of steps) executeStep(step, copy, env);
    requireTrue(
      steps.length > 0,
      "Perfil incompleto. Defina as verificações do projeto.",
    );
    requireTrue(
      at("rev-parse", "HEAD") === sha &&
        !at("status", "--porcelain", "--untracked-files=no"),
      "A validação alterou arquivos versionados.",
    );
    clean();
    requireTrue(head() === sha, "O commit mudou durante a validação.");
    console.log("Perfil local aprovado", sha);
  } finally {
    rmSync(temp, { recursive: true, force: true, maxRetries: 4 });
  }
}
function transfer(sha) {
  const url = confirmed();
  const ref = "refs/heads/candidatos/" + sha;
  const expected = sha + "\t" + ref;
  if (action === "enviar") {
    preventRelay();
    validate(sha, true);
    requireTrue(
      confirmed() === url && head() === sha,
      "Destino ou commit alterado.",
    );
    preventRelay();
    receiver(config("astrobr.vpsAccount"));
    const refs = transport(["ls-remote", "--refs", "vps"]);
    checkRefs(refs);
    if (!refs.split("\n").includes(expected)) {
      try {
        transport([
          "push",
          "--no-follow-tags",
          "--recurse-submodules=no",
          "vps",
          sha + ":" + ref,
        ]);
      } catch {
        console.warn(
          "Push sem confirmação. Consultando a mesma referência, sem repetir o envio.",
        );
      }
    }
  }
  const actual = transport(["ls-remote", "--exit-code", "--refs", "vps", ref]);
  requireTrue(
    actual === expected,
    "Recebimento não confirmado. Confira o SHA na VPS.",
  );
  console.log("Recebido na VPS", project.name, ref, "Sem publicação.");
}
function main() {
  requireTrue(
    realpathSync(git("rev-parse", "--show-toplevel")) === root,
    "Use o clone correto.",
  );
  requireTrue(
    /^[a-zA-Z0-9][A-Za-z0-9-]*$/.test(project.name),
    "Projeto inválido.",
  );
  requireTrue(
    !others.length && (!arg || ["configurar", "consultar"].includes(action)),
    "Parâmetros inesperados.",
  );
  const sha = action === "consultar" && arg ? arg : head();
  requireTrue(isSha(sha), "Use o SHA completo do commit.");
  console.log(project.name, sha);
  if (action === "configurar") return setup();
  if (action === "consultar") return transfer(sha);
  if (action === "previa") {
    console.log(
      remoteExists() ? confirmed() : "VPS ainda não configurada",
      "refs/heads/candidatos/" + sha,
    );
    console.log(project.notes);
    console.log("Etapas", JSON.stringify(project.full));
    return;
  }
  if (action === "rapido") {
    run(process.execPath, ["--check", join(dir, "cli.mjs")]);
    git("diff", "--check");
    git("diff", "--cached", "--check");
    for (const step of project.fast)
      executeStep(step, root, { ...localEnv, NODE_ENV: "test" });
    console.log("Verificação rápida concluída.");
    return;
  }
  requireTrue(
    ["validar", "enviar"].includes(action),
    "Use previa, rapido, validar, configurar conta@alias, enviar ou consultar [SHA].",
  );
  const record = {
    projeto: project.name,
    sha,
    acao: action,
    inicio: new Date().toISOString(),
    etapas: project.full,
    escopo: project.notes,
    resultado: "sem confirmação",
  };
  try {
    if (action === "validar") validate(sha, false);
    else transfer(sha);
    record.resultado =
      action === "validar"
        ? "perfil local aprovado"
        : "recebido sem publicação";
  } finally {
    const file = resolve(
      root,
      git(
        "rev-parse",
        "--git-path",
        "git-vps-" + sha + "-" + action + "-" + Date.now() + ".json",
      ),
    );
    writeFileSync(
      file,
      JSON.stringify({ ...record, fim: new Date().toISOString() }, null, 2) +
        "\n",
      { mode: 0o600, flag: "wx" },
    );
    console.log("Registro local", file);
  }
}
try {
  main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
