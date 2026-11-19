import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { fetchStatusOnly } from "./url-verifier.js";

/** Servidor local: responde o status pedido no caminho e, no 200, tenta mandar um corpo grande. */
function startServer(): Promise<{ url: string; close: () => void; bodyBytesSent: () => number }> {
  let sent = 0;
  const server = http.createServer((req, res) => {
    if (req.url === "/ativo") {
      res.writeHead(200, { "content-type": "text/html" });
      const chunk = Buffer.alloc(64 * 1024, "x");
      const timer = setInterval(() => {
        if (res.destroyed) return clearInterval(timer);
        sent += chunk.length;
        res.write(chunk);
      }, 5);
      res.on("close", () => clearInterval(timer));
    } else if (req.url === "/removido") {
      res.writeHead(410).end("Anúncio não encontrado");
    } else {
      res.writeHead(301, { location: "/" }).end();
    }
  });
  return new Promise((resolve) =>
    server.listen(0, "127.0.0.1", () =>
      resolve({
        url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
        close: () => { server.closeAllConnections(); server.close(); },
        bodyBytesSent: () => sent,
      })
    )
  );
}

const opts = (url: string) => ({ url, followRedirect: false, throwHttpErrors: false, retry: { limit: 0 } });

test("fetchStatusOnly: 200 devolve o status e fecha a conexão sem baixar a página inteira", async () => {
  const server = await startServer();
  try {
    const result = await fetchStatusOnly(opts(`${server.url}/ativo`));
    assert.equal(result.statusCode, 200);
    await new Promise((r) => setTimeout(r, 200));
    assert.ok(server.bodyBytesSent() < 1024 * 1024, `servidor chegou a enviar ${server.bodyBytesSent()} bytes`);
  } finally {
    server.close();
  }
});

test("fetchStatusOnly: 410 (removido) e redirect chegam como status, sem virar erro", async () => {
  const server = await startServer();
  try {
    assert.equal((await fetchStatusOnly(opts(`${server.url}/removido`))).statusCode, 410);
    const redirect = await fetchStatusOnly(opts(`${server.url}/outro`));
    assert.equal(redirect.statusCode, 301);
    assert.equal(redirect.headers.location, "/");
  } finally {
    server.close();
  }
});

test("fetchStatusOnly: servidor fora do ar rejeita (vira ERROR no verificador, nunca remoção)", async () => {
  await assert.rejects(fetchStatusOnly(opts("http://127.0.0.1:1/")));
});
