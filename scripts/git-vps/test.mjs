import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

test(
  "Git local → candidato conferido, sem GitHub ou VPS real",
  {
    skip:
      process.platform === "win32" &&
      "Execute no WSL ou Linux para simular SSH com /bin/sh",
  },
  (t) => {
    const root = mkdtempSync(join(tmpdir(), "git-vps-"));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const repo = join(root, "projeto"),
      dir = join(repo, "scripts/git-vps");
    const bare = join(root, "vps.git"),
      trace = join(root, "registro");
    const env = {
      HOME: root,
      PATH: root + ":" + process.env.PATH,
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_ALLOW_PROTOCOL: "file:ssh",
      GIT_TERMINAL_PROMPT: "0",
      LC_ALL: "C",
    };
    mkdirSync(dir, { recursive: true });
    writeFileSync(trace, "");
    const events = () =>
      readFileSync(trace, "utf8").trim().split("\n").filter(Boolean);
    const run = (cmd, args, ok = true) => {
      const r = spawnSync(cmd, args, {
        cwd: repo,
        env,
        encoding: "utf8",
        timeout: 60000,
      });
      if (r.error) throw r.error;
      assert.notEqual(r.status, null, r.signal);
      assert.equal(
        r.status === 0,
        ok,
        args.join(" ") + "\n" + r.stdout + r.stderr,
      );
      return r.stdout.trim();
    };
    const git = (...args) => run("git", args);
    const cli = (...args) =>
      run(process.execPath, ["scripts/git-vps/cli.mjs", ...args]);
    const blocked = () =>
      run(process.execPath, ["scripts/git-vps/cli.mjs", "enviar"], false);
    const refs = () =>
      git(
        "--git-dir",
        bare,
        "for-each-ref",
        "--format=%(objectname) %(refname)",
      );
    const stub = (name, body) =>
      writeFileSync(
        join(root, name),
        '#!/bin/sh\nset -eu\nbase=$(dirname "$0")\n' + body,
        { mode: 0o755 },
      );
    stub(
      "ssh",
      `
case " $* " in *" -G "*) exit 0;; esac
while [ "$#" -gt 2 ]; do shift; done
if [ "$1" = git-teste@vps-teste ]; then
  case "$2" in
    astrobr-vps-check) test ! -f "$base/incorreto" || exit 1; echo "git-vps/1 Teste"; exit 0;;
    "git-upload-pack '/srv/git/Teste.git'") echo leitura >> "$base/registro"; exec git upload-pack "$base/vps.git";;
    "git-receive-pack '/srv/git/Teste.git'") echo envio >> "$base/registro"; exec git receive-pack "$base/vps.git";;
  esac
fi
echo recusado >> "$base/registro"
exit 90
`,
    );
    stub(
      "gitleaks",
      `
case "$1" in version|--version) echo 8.30.0; exit 0;; esac
echo scanner >> "$base/registro"
if [ -e "$base/bloquear" ]; then exit 1; fi
`,
    );
    copyFileSync(new URL("./cli.mjs", import.meta.url), join(dir, "cli.mjs"));
    writeFileSync(
      join(dir, "projeto.json"),
      JSON.stringify({
        name: "Teste",
        fast: [],
        full: [[".", "node", "checks.mjs"]],
        notes: "Somente testes",
      }),
    );
    writeFileSync(
      join(repo, "checks.mjs"),
      `
import { appendFileSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
if (process.cwd() === ${JSON.stringify(repo)}) process.exit(2)
const head = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
appendFileSync(${JSON.stringify(trace)}, head + '\\n')
if (existsSync('quebrado')) process.exit(3)
`,
    );
    git("init", "--bare", bare);
    git("init", "-b", "feat/teste");
    git("config", "user.name", "Teste");
    git("config", "user.email", "teste@example.invalid");
    git("config", "push.followTags", "true");
    const origin = "git-teste@origem-invalida:/srv/git/Teste.git";
    git("remote", "add", "origin", origin);
    git("add", ".");
    git("commit", "-m", "base");
    git("tag", "-a", "local", "-m", "somente local");
    const sha = git("rev-parse", "HEAD");
    cli("previa");
    cli("rapido");
    cli("validar");
    assert(events().includes(sha));
    assert(!events().includes("leitura"));
    writeFileSync(join(root, "incorreto"), "");
    run(
      process.execPath,
      ["scripts/git-vps/cli.mjs", "configurar", "git-teste@vps-teste"],
      false,
    );
    assert.equal(git("remote"), "origin");
    rmSync(join(root, "incorreto"));
    cli("configurar", "git-teste@vps-teste");
    writeFileSync(
      join(repo, ".git", "hooks", "pre-push"),
      "#!/bin/sh\nexit 0\n",
      { mode: 0o755 },
    );
    blocked();
    rmSync(join(repo, ".git", "hooks", "pre-push"));
    assert.equal(
      git("remote", "get-url", "vps"),
      "git-teste@vps-teste:/srv/git/Teste.git",
    );
    assert(events().includes("leitura"));
    git("config", "remote.vps.pushurl", origin);
    blocked();
    git("config", "--unset", "remote.vps.pushurl");
    writeFileSync(join(root, "bloquear"), "");
    blocked();
    assert(events().includes("scanner"));
    rmSync(join(root, "bloquear"));
    assert.equal(refs(), "");
    assert(!events().includes("envio"));
    const start = events().length;
    cli("enviar");
    const sent = events().slice(start);
    assert(sent.includes(sha) && sent.includes("scanner"));
    assert(
      sent.indexOf(sha) < sent.indexOf("envio") &&
        sent.indexOf("scanner") < sent.indexOf("envio"),
    );
    assert(sent.lastIndexOf("leitura") > sent.indexOf("envio"));
    const expected = sha + " refs/heads/candidatos/" + sha;
    assert.equal(refs(), expected);
    cli("consultar", sha);
    cli("enviar");
    assert.equal(refs(), expected);
    writeFileSync(join(repo, "quebrado"), "");
    git("add", "quebrado");
    git("commit", "-m", "teste deve falhar");
    blocked();
    assert(events().includes(git("rev-parse", "HEAD")));
    assert.equal(refs(), expected);
    assert.equal(git("remote", "get-url", "origin"), origin);
    assert(!events().includes("recusado"));
  },
);
