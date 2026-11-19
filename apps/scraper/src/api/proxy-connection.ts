// ============================================================
// Conexão persistente com o proxy, por worker (scraper, enriquecedor e verificador)
//
// O got-scraping abre túnel + handshake TLS novos a cada requisição (~5-6 KB
// cobrados pelo proxy). Aqui cada worker mantém um túnel aberto e reaproveita
// enquanto o anúncio responde; só abre outro depois de bloqueio ou erro.
// O disfarce de navegador continua: as cifras TLS e os headers vêm do got-scraping.
// ============================================================

import http from "node:http";
import https from "node:https";
import tls from "node:tls";
import type { Duplex } from "node:stream";
import http2Wrapper from "http2-wrapper";

/** Agente https com túnel CONNECT pelo proxy e keep-alive (1 conexão por worker). */
class KeepAliveProxyAgent extends https.Agent {
  private readonly proxy: URL;
  private readonly proxyAuth: string | undefined;

  constructor(proxyUrl: string) {
    super({ keepAlive: true, maxSockets: 1, maxFreeSockets: 1 });
    this.proxy = new URL(proxyUrl);
    this.proxyAuth = this.proxy.username
      ? "Basic " +
        Buffer.from(
          `${decodeURIComponent(this.proxy.username)}:${decodeURIComponent(this.proxy.password)}`
        ).toString("base64")
      : undefined;
  }

  // Assinatura de callback do https.Agent (não tipada no @types/node).
  createConnection(
    options: tls.ConnectionOptions & { host: string; port: number },
    callback: (err: Error | null, socket?: Duplex) => void
  ): undefined {
    const target = `${options.host}:${options.port}`;
    const connectRequest = http.request({
      host: this.proxy.hostname,
      port: Number(this.proxy.port) || 80,
      method: "CONNECT",
      path: target,
      headers: {
        host: target,
        ...(this.proxyAuth ? { "proxy-authorization": this.proxyAuth } : {}),
      },
      agent: false,
    });

    connectRequest.once("connect", (response, socket) => {
      if (response.statusCode !== 200) {
        socket.destroy();
        callback(new Error(`Proxy respondeu ${response.statusCode} ao abrir o túnel`));
        return;
      }
      // TLS dentro do túnel, com as opções (cifras de navegador) que o got-scraping montou.
      callback(null, tls.connect({ ...options, socket }));
    });
    connectRequest.once("error", (error) => callback(error));
    connectRequest.end();
    return undefined;
  }
}

interface WorkerConnection {
  proxyUrl: string;
  agent: KeepAliveProxyAgent;
  /** Headers de navegador fixos enquanto a conexão vive (o got-scraping guarda aqui). */
  sessionData: Record<string, unknown>;
}

const connections = new Map<number | string, WorkerConnection>();

/**
 * Conexão do worker para o proxy informado. Se a URL do proxy mudou
 * (sessão sticky rotacionada), descarta a anterior e cria outra.
 */
export function getWorkerConnection(slot: number | string, proxyUrl: string): WorkerConnection {
  const current = connections.get(slot);
  if (current && current.proxyUrl === proxyUrl) {
    return current;
  }
  current?.agent.destroy();
  const created: WorkerConnection = {
    proxyUrl,
    agent: new KeepAliveProxyAgent(proxyUrl),
    sessionData: {},
  };
  connections.set(slot, created);
  return created;
}

/** Fecha a conexão do worker: a próxima requisição sai por túnel (e IP) novo. */
export function dropWorkerConnection(slot: number | string): void {
  connections.get(slot)?.agent.destroy();
  connections.delete(slot);
}

/**
 * Sem `proxyUrl`, o got-scraping sondaria o site por conexão DIRETA (sem proxy)
 * para descobrir se ele fala HTTP/2. Pré-definir HTTP/1.1 no cache evita essa sonda.
 */
export function pinHttp1(url: string): void {
  const { hostname, port } = new URL(url);
  http2Wrapper.auto.protocolCache.set(`${hostname}:${port || 443}:h2,http/1.1`, "http/1.1");
}
