// Serves dist-demo/ exactly as a static host would: files as-is, and the
// single-page shell for any other path. Usage: pnpm preview:demo [port]
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, resolve } from "node:path";

const root = resolve("dist-demo");
const port = Number(process.argv[2] ?? process.env.PORT ?? 4173);

const types = {
	".html": "text/html; charset=utf-8",
	".js": "text/javascript; charset=utf-8",
	".css": "text/css; charset=utf-8",
	".json": "application/json",
	".svg": "image/svg+xml",
	".png": "image/png",
	".jpg": "image/jpeg",
	".webp": "image/webp",
	".ico": "image/x-icon",
	".woff2": "font/woff2",
	".wasm": "application/wasm",
};

if (!existsSync(join(root, "index.html"))) {
	console.error("[demo] dist-demo/ not found. Run `pnpm build:demo` first.");
	process.exit(1);
}

createServer((req, res) => {
	const pathname = decodeURIComponent(
		new URL(req.url ?? "/", "http://localhost").pathname,
	);
	let file = normalize(join(root, pathname));
	const isFile =
		file.startsWith(root) && existsSync(file) && statSync(file).isFile();
	if (!isFile) {
		file = join(root, "index.html");
	}
	res.writeHead(200, {
		"Content-Type": types[extname(file)] ?? "application/octet-stream",
	});
	createReadStream(file).pipe(res);
}).listen(port, () => {
	console.log(`[demo] http://localhost:${port}/`);
});
