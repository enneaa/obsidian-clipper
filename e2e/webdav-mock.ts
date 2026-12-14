import http from 'http';
import type { AddressInfo } from 'net';

export interface WebdavMock {
	url: string;
	requests: string[];
	files: Map<string, string>;
	close: () => Promise<void>;
}

/**
 * Minimal WebDAV server for the sync end-to-end test.
 *
 * Supports the subset the sync engine uses: MKCOL, HEAD, GET, PUT with
 * `If-Match` / `If-None-Match` preconditions, and PROPFIND. A rejected
 * precondition answers 412, which is what "fail closed" relies on.
 */
export async function startWebdavMock(): Promise<WebdavMock> {
	const files = new Map<string, string>();
	const requests: string[] = [];
	let counter = 0;

	const server = http.createServer((req, res) => {
		const url = req.url || '/';
		requests.push(`${req.method} ${url}`);
		const method = req.method || 'GET';

		if (method === 'PROPFIND') {
			res.writeHead(207, { 'Content-Type': 'application/xml' });
			res.end('<?xml version="1.0"?><D:multistatus xmlns:D="DAV:"></D:multistatus>');
			return;
		}

		if (method === 'MKCOL') {
			res.writeHead(201);
			res.end();
			return;
		}

		const etag = () => `"v${files.get(url)?.length ?? 0}-${url.length}"`;

		if (method === 'HEAD') {
			if (!files.has(url)) {
				res.writeHead(404);
				res.end();
				return;
			}
			const body = files.get(url) as string;
			res.writeHead(200, { ETag: etag(), 'Content-Length': Buffer.byteLength(body) });
			res.end();
			return;
		}

		if (method === 'GET') {
			if (!files.has(url)) {
				res.writeHead(404);
				res.end();
				return;
			}
			res.writeHead(200, { ETag: etag(), 'Content-Type': 'application/octet-stream' });
			res.end(files.get(url));
			return;
		}

		if (method !== 'PUT') {
			res.writeHead(405);
			res.end();
			return;
		}

		const chunks: Buffer[] = [];
		req.on('data', chunk => chunks.push(chunk));
		req.on('end', () => {
			const body = Buffer.concat(chunks).toString('utf8');
			const ifMatch = req.headers['if-match'];
			const ifNoneMatch = req.headers['if-none-match'];

			if (ifNoneMatch === '*' && files.has(url)) {
				res.writeHead(412);
				res.end();
				return;
			}
			if (typeof ifMatch === 'string' && ifMatch !== etag()) {
				res.writeHead(412);
				res.end();
				return;
			}

			counter += 1;
			const existed = files.has(url);
			files.set(url, body);
			res.writeHead(existed ? 200 : 201, { ETag: `"v${counter}-${url.length}"` });
			res.end();
		});
	});

	await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
	const { port } = server.address() as AddressInfo;

	return {
		url: `http://127.0.0.1:${port}/dav`,
		requests,
		files,
		close: () => new Promise<void>(resolve => server.close(() => resolve())),
	};
}
