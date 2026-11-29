import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";

/** Como o global-setup do E2E, e depois o seed de demonstração (D67): as capturas usam só dados fictícios. */
export default function capturasSetup(): void {
  // Os workers herdam o ambiente: e2e/capturas.ts só data o conjunto se as seis imagens forem mais novas que isto.
  process.env.CAPTURAS_START = String(Date.now());
  const testEnv = parseEnv(readFileSync(".env.test", "utf8"));
  const env = { ...process.env, ...testEnv };
  execFileSync("pnpm", ["exec", "tsx", "e2e/prepare-db.ts"], { stdio: "inherit", env });
  execFileSync("pnpm", ["exec", "tsx", "src/db/seed-demo.ts"], { stdio: "inherit", env });
}
