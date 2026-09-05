import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const temporary = mkdtempSync(join(tmpdir(), "oid64-package-"));
const npm = process.platform === "win32" ? "npm.cmd" : "npm";
const execute = (command, args, cwd) =>
  execFileSync(command, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });

try {
  const [archive] = JSON.parse(
    execute(npm, ["pack", "--json", "--ignore-scripts", "--pack-destination", temporary], root),
  );
  writeFileSync(join(temporary, "package.json"), JSON.stringify({ private: true, type: "module" }));
  execute(
    npm,
    [
      "install",
      "--ignore-scripts",
      "--no-audit",
      "--no-fund",
      "--package-lock=false",
      join(temporary, archive.filename),
    ],
    temporary,
  );
  copyFileSync(new URL("./package-smoke.mjs", import.meta.url), join(temporary, "smoke.mjs"));
  process.stdout.write(execute(process.execPath, ["smoke.mjs"], temporary));

  // Resolve declarations as a consumer outside the repository, without Bun or Node ambient types.
  writeFileSync(
    join(temporary, "consumer.ts"),
    `
    import { Encoder, Oid64Error, DEFAULT_BASE, oid64 } from "oid64";
    const encoder: Encoder = new Encoder(DEFAULT_BASE);
    const encoded: string = encoder.fromObjectId("581653766c5dbc10f0aceb55");
    const decoded: Uint8Array = oid64.toBinObjectId(encoded);
    const integer: bigint = oid64.toBigInt(oid64.fromBigInt(123n));
    const error: Error = new Oid64Error("invalid");
    // @ts-expect-error alphabet is read-only
    encoder.base = "invalid";
    // @ts-expect-error bigint API rejects numbers
    encoder.fromBigInt(123);
  `,
  );
  writeFileSync(
    join(temporary, "tsconfig.json"),
    JSON.stringify({
      compilerOptions: {
        strict: true,
        noEmit: true,
        target: "ES2024",
        module: "NodeNext",
        types: [],
        lib: ["ES2024"],
      },
      files: ["consumer.ts"],
    }),
  );
  execute(
    join(root, "node_modules", ".bin", "tsc"),
    ["-p", join(temporary, "tsconfig.json")],
    root,
  );
  console.log(
    `Package declarations OK; archive ${archive.size} bytes (${archive.unpackedSize} unpacked).`,
  );
} finally {
  rmSync(temporary, { recursive: true, force: true });
}
