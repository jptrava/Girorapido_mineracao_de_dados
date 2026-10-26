// ============================================================
// Fila de concorrência fixa — até `concurrency` tarefas em paralelo.
// Quando uma termina, a próxima começa na hora (sem esperar o lote inteiro).
// `slot` identifica o worker da fila (usado para fixar a sessão do proxy).
// ============================================================

export async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T, slot: number) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const workerCount = Math.min(Math.max(1, concurrency), items.length);

  const workers = Array.from({ length: workerCount }, async (_, slot) => {
    while (next < items.length) {
      const index = next++;
      results[index] = await fn(items[index], slot);
    }
  });

  await Promise.all(workers);
  return results;
}
