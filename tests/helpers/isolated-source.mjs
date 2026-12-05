import { cp, copyFile, mkdir, symlink } from "node:fs/promises";
import { resolve, join, relative } from "node:path";

// Runtime/build tools may rewrite next-env.d.ts and generated types. Run them
// against a new source copy, retaining existing real and historical outputs.
export async function isolatedSource(runRoot) {
  const parent = resolve(".compatibility-verification");
  const target = resolve(runRoot);
  if (relative(parent, target).startsWith("..") || target === parent) throw new Error("Isolated output must be a new verification child.");
  const app = join(target, "app");
  await mkdir(app); // Never overwrite a previous run.
  for (const name of ["src", "public"]) await cp(resolve(name), join(app, name), { recursive: true, errorOnExist: true, force: false });
  for (const name of ["package.json", "package-lock.json", "next.config.ts", "tsconfig.json", "next-env.d.ts", "eslint.config.mjs", "AGENTS.md"]) await copyFile(resolve(name), join(app, name));
  await symlink(resolve("node_modules"), join(app, "node_modules"), process.platform === "win32" ? "junction" : "dir");
  return app;
}
