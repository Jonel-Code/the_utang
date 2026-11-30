// Runs after `vite build --mode demo`. Adds the fallback files static hosts
// use to send every path to the single-page shell, since the demo build has
// no server to answer deep links such as /try/peers.
import { copyFileSync, existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const outDir = "dist-demo";
const shell = join(outDir, "index.html");

if (!existsSync(shell)) {
	console.error(`[demo] ${shell} is missing; did the build fail?`);
	process.exit(1);
}

// GitHub Pages and most simple hosts serve 404.html for unknown paths.
copyFileSync(shell, join(outDir, "404.html"));
// Netlify and Cloudflare Pages read _redirects.
writeFileSync(join(outDir, "_redirects"), "/* /index.html 200\n");

console.log(`[demo] Static frontend-only build ready in ${outDir}/`);
console.log("[demo] Preview it with: pnpm preview:demo");
