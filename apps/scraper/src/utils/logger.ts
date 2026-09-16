// ============================================================
// Logger — logging padronizado para Apify e self-hosted
// ============================================================

const isApify = !!process.env.APIFY_IS_AT_HOME;

function timestamp(): string {
  return new Date().toISOString();
}

function format(level: string, message: string, data?: Record<string, unknown>): string {
  const ts = timestamp();
  const dataStr = data ? ` ${JSON.stringify(data)}` : "";
  return `[${ts}] [${level}] ${message}${dataStr}`;
}

export const log = {
  info(message: string, data?: Record<string, unknown>): void {
    console.log(format("INFO", message, data));
  },

  warn(message: string, data?: Record<string, unknown>): void {
    console.warn(format("WARN", message, data));
  },

  error(message: string, data?: Record<string, unknown>): void {
    console.error(format("ERROR", message, data));
  },

  debug(message: string, data?: Record<string, unknown>): void {
    if (process.env.DEBUG === "true" || !isApify) {
      console.log(format("DEBUG", message, data));
    }
  },

  /** Log de progresso com contadores */
  progress(current: number, total: number, label: string): void {
    const pct = total > 0 ? Math.round((current / total) * 100) : 0;
    console.log(format("INFO", `${label}: ${current}/${total} (${pct}%)`));
  },
};
