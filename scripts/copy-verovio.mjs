// Copy Verovio's notation engine (WebAssembly modules) into public/verovio so the phone loads it
// as a plain cached file instead of it going through the bundler. Runs before `dev` and `build`.
import { copyFileSync, mkdirSync, readFileSync } from "node:fs";

mkdirSync("public/verovio", { recursive: true });
for (const f of ["verovio-module.mjs", "verovio-module-hum.mjs"]) copyFileSync(`node_modules/verovio/dist/${f}`, `public/verovio/${f}`);
const { version } = JSON.parse(readFileSync("node_modules/verovio/package.json", "utf8"));
console.log(`verovio ${version} copied to public/verovio`);
