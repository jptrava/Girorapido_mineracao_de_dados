/**
 * Captura os prints do sistema usados na landing (src/landing/prints).
 *
 * Uso (dentro de apps/frontend):
 *   PRINTS_EMAIL=... PRINTS_SENHA=... npm run prints:landing
 *
 * Variáveis:
 *   PRINTS_BASE_URL  endereço do sistema (padrão http://localhost:5173)
 *   PRINTS_EMAIL     login de uma conta com assinatura ativa
 *   PRINTS_SENHA     senha dessa conta
 *   PRINTS_UF        estado dos prints (padrão SP)
 *   PRINTS_SAIDA     pasta de saída (padrão src/landing/prints)
 *
 * Os prints precisam vir de um ambiente com dados reais: o script se recusa a rodar
 * contra um banco que só tem o seed de desenvolvimento.
 * Usa o Chrome instalado na máquina (playwright-core, sem baixar navegador).
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';
import type { Page } from 'playwright-core';
import sharp from 'sharp';

const BASE_URL = (process.env.PRINTS_BASE_URL ?? 'http://localhost:5173').replace(/\/$/, '');
const EMAIL = process.env.PRINTS_EMAIL;
const SENHA = process.env.PRINTS_SENHA;
const UF = process.env.PRINTS_UF ?? 'SP';
const SAIDA = path.resolve(process.env.PRINTS_SAIDA ?? 'src/landing/prints');

const VIEWPORT = { width: 1440, height: 900 };
const LIMITE_BYTES = 400 * 1024;

/**
 * Tira do print o que não é produto: ações da conta, o nome do portal no botão do
 * anúncio (desfocado) e animações que deixariam a captura no meio do movimento.
 */
const CSS_DO_PRINT = `
  .header__actions { visibility: hidden !important; }
  .opportunity-card__link { filter: blur(7px) !important; }
  *, *::before, *::after { animation: none !important; transition: none !important; caret-color: transparent !important; }
  ::-webkit-scrollbar { display: none !important; }
`;

interface Medida {
  largura: number;
  altura: number;
}

async function entrar(page: Page) {
  await page.goto(`${BASE_URL}/login`);
  await page.fill('#login-email', EMAIL!);
  await page.fill('#login-password', SENHA!);
  await page.click('button[type="submit"]');
  await page.waitForURL(/\/(dashboard|oportunidades)/, { timeout: 20_000 });
}

/** O seed de desenvolvimento não tem link de anúncio; coleta real sempre tem. */
async function exigirDadosReais(page: Page) {
  await page.goto(`${BASE_URL}/oportunidades?uf=${UF}`);
  await page.waitForSelector('.opportunity-card', { timeout: 20_000 });
  const links = await page.$$eval('.opportunity-card__link', (as) => as.map((a) => (a as HTMLAnchorElement).href));
  const reais = links.filter((href) => /^https?:\/\//.test(href) && !href.includes('example') && !href.includes('seed'));
  if (reais.length === 0) {
    throw new Error(
      `As oportunidades de ${UF} em ${BASE_URL} não têm link de anúncio real: parece o seed de desenvolvimento. ` +
        'Aponte PRINTS_BASE_URL para um ambiente com dados coletados.',
    );
  }
}

async function esperarTela(page: Page, seletor: string) {
  await page.waitForSelector(seletor, { timeout: 20_000 });
  await page.addStyleTag({ content: CSS_DO_PRINT });
  await page.waitForLoadState('networkidle');
  // Fotos dos anúncios: espera as que estão na tela terminarem de carregar.
  await page.evaluate(() =>
    Promise.all(
      Array.from(document.images)
        .filter((img) => img.getBoundingClientRect().top < window.innerHeight && !img.complete)
        .map((img) => new Promise((ok) => { img.onload = img.onerror = ok; })),
    ),
  );
  await page.waitForTimeout(400);
}

/** Grava WebP (o que a página usa) e PNG reduzido (fallback), os dois abaixo do limite. */
async function salvar(nome: string, png: Buffer): Promise<Medida> {
  const { width = 0, height = 0 } = await sharp(png).metadata();

  let qualidade = 82;
  let webp = await sharp(png).webp({ quality: qualidade }).toBuffer();
  while (webp.length > LIMITE_BYTES && qualidade > 40) {
    qualidade -= 8;
    webp = await sharp(png).webp({ quality: qualidade }).toBuffer();
  }
  await writeFile(path.join(SAIDA, `${nome}.webp`), webp);

  let larguraPng = Math.min(width, VIEWPORT.width);
  let fallback = await sharp(png).resize({ width: larguraPng }).png({ palette: true, quality: 80 }).toBuffer();
  while (fallback.length > LIMITE_BYTES && larguraPng > 720) {
    larguraPng = Math.round(larguraPng * 0.85);
    fallback = await sharp(png).resize({ width: larguraPng }).png({ palette: true, quality: 70 }).toBuffer();
  }
  await writeFile(path.join(SAIDA, `${nome}.png`), fallback);

  const kb = (bytes: number) => `${Math.round(bytes / 1024)} KB`;
  console.log(`  ${nome}: webp ${kb(webp.length)} (q${qualidade}), png ${kb(fallback.length)} (${larguraPng}px)`);
  return { largura: width, altura: height };
}

async function main() {
  if (!EMAIL || !SENHA) {
    throw new Error('Informe PRINTS_EMAIL e PRINTS_SENHA (conta com assinatura ativa).');
  }
  await mkdir(SAIDA, { recursive: true });

  const browser = await chromium.launch({ channel: 'chrome' });
  const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 2, locale: 'pt-BR' });
  const page = await context.newPage();
  const medidas: Record<string, Medida> = {};

  try {
    console.log(`Capturando de ${BASE_URL} (${UF})`);
    await entrar(page);
    if (!process.env.PRINTS_ACEITA_SEED) await exigirDadosReais(page);

    await page.goto(`${BASE_URL}/dashboard?uf=${UF}`);
    await esperarTela(page, '.ranking-table, table');
    medidas['ranking'] = await salvar('ranking', await page.screenshot());

    await page.goto(`${BASE_URL}/oportunidades?uf=${UF}`);
    await esperarTela(page, '.opportunity-card');
    const oportunidades = await page.screenshot();
    medidas['oportunidades'] = await salvar('oportunidades', oportunidades);
    // O hero usa a mesma tela: é o print que resume o produto.
    medidas['hero'] = await salvar('hero', oportunidades);

    // Recorte: o primeiro anúncio com margem positiva.
    const card = page.locator('.opportunity-card:not(:has(.opportunity-card__margin--none))').first();
    medidas['oportunidade-zoom'] = await salvar('oportunidade-zoom', await card.screenshot());

    await writeFile(path.join(SAIDA, 'manifest.json'), `${JSON.stringify(medidas, null, 2)}\n`);
    console.log(`Prints gravados em ${SAIDA}`);
    console.log('Antes de publicar, confira cada imagem: nenhum nome ou telefone de vendedor, nenhuma marca de portal nas fotos.');
  } finally {
    await browser.close();
  }
}

main().catch((erro) => {
  console.error(erro instanceof Error ? erro.message : erro);
  process.exit(1);
});
