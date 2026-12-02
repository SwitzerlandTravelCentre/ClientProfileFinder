import { spawn } from "node:child_process";
const child = spawn(
  process.execPath,
  [
    "node_modules/@playwright/test/cli.js",
    "test",
    "tests/e2e/request-flow.spec.ts",
  ],
  { stdio: "inherit", env: { ...process.env, FLOW_FIXTURE: "1" } },
);
child.on("exit", (code) => process.exit(code ?? 1));
