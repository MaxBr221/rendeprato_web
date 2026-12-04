import {
  GOAL_METADATA,
  formatBrl,
  formatCalories,
  formatDecimal1,
  formatGrams,
  formatMarketSection,
  getMarketSectionOrder,
} from './format';
import type {
  GoalType,
  PantryItemUsedResponse,
  ShoppingBasketItemResponse,
} from '../types/api';

export const DEFAULT_SHARE_EDUCATIONAL_NOTICE =
  'Planejamento econômico e educativo baseado em valores nutricionais de referência (não substitui acompanhamento de nutricionista).';

export const CARD_VISUAL_WIDTH = 1080;
export const CARD_VISUAL_HEIGHT = 1920;

export interface VisualCardBasketInput {
  goal: GoalType;
  weeklyBudgetBrl?: number;
  estimatedTotalBrl: number;
  targetDailyProteinGrams?: number;
  estimatedDailyProteinGrams: number;
  estimatedDailyCalories: number;
  shoppingList: readonly ShoppingBasketItemResponse[];
  pantryItemsUsed?: readonly PantryItemUsedResponse[];
  notes?: readonly string[];
}

export interface VisualCardBuildOptions {
  title?: string;
  headline?: string;
  accumulatedSavingsBrl?: number;
}

export interface VisualCardModel {
  title: string;
  headline: string;
  goalLabel: string;
  totalSpendLabel: string;
  budgetLabel: string | null;
  proteinLabel: string;
  proteinTargetLabel: string | null;
  caloriesLabel: string;
  itemsCount: number;
  pantryCount: number;
  savingsLabel: string | null;
  educationalNotice: string;
}

export interface BlobDownloadDeps {
  createAnchor?: () => HTMLAnchorElement;
  urlApi?: Pick<typeof URL, 'createObjectURL' | 'revokeObjectURL'>;
}

export interface ExportVisualCardDeps extends BlobDownloadDeps {
  createCanvas?: () => HTMLCanvasElement;
  navigatorObj?: {
    share?: (data: ShareData) => Promise<void>;
    canShare?: (data: ShareData) => boolean;
  };
}

export interface ExportVisualCardResult {
  method: 'shared' | 'downloaded';
  fileName: string;
}

const SHARED_PATH_REGEX = /^\/compartilhado\/([^/?#]+)\/?$/i;

/**
 * Seleciona a nota educativa CFN quando presente nas observações ou retorna o aviso padrão.
 */
export function resolveEducationalNotice(notes?: readonly string[]): string {
  const found = (notes ?? []).find((note) => {
    const lower = note.toLowerCase();
    return lower.includes('nutricionista') || lower.includes('educativo');
  });
  return found ?? DEFAULT_SHARE_EDUCATIONAL_NOTICE;
}

function buildHeadlineFromMetrics(
  dailyProteinGrams: number,
  estimatedTotalBrl: number
): string {
  return `Minha semana com ${formatDecimal1(dailyProteinGrams)}g proteína/dia gastando ${formatBrl(estimatedTotalBrl)}`;
}

/**
 * Agrupa itens de compra na ordem canônica de circulação pelos Setores do Mercado.
 */
export function groupBasketItemsByMarketSection(
  items: readonly ShoppingBasketItemResponse[]
): Array<{ sectionLabel: string; items: ShoppingBasketItemResponse[] }> {
  const bySection = new Map<
    string,
    { order: number; items: ShoppingBasketItemResponse[] }
  >();

  for (const item of items) {
    const sectionLabel = formatMarketSection(item.marketSection);
    const existing = bySection.get(sectionLabel);
    if (existing) {
      existing.items.push(item);
      continue;
    }
    bySection.set(sectionLabel, {
      order: getMarketSectionOrder(item.marketSection),
      items: [item],
    });
  }

  return Array.from(bySection.entries())
    .sort(([, a], [, b]) => a.order - b.order)
    .map(([sectionLabel, group]) => ({
      sectionLabel,
      items: group.items,
    }));
}

/**
 * Constrói o modelo de apresentação do Card Visual (9:16) preservando métricas e aviso educativo.
 */
export function buildVisualCardModel(
  basket: VisualCardBasketInput,
  options: VisualCardBuildOptions = {}
): VisualCardModel {
  const title = (options.title ?? '').trim() || 'Minha Cesta Semanal';
  const headline =
    (options.headline ?? '').trim() ||
    buildHeadlineFromMetrics(
      basket.estimatedDailyProteinGrams,
      basket.estimatedTotalBrl
    );
  const goalLabel = GOAL_METADATA[basket.goal]?.label ?? basket.goal;
  const hasBudget =
    typeof basket.weeklyBudgetBrl === 'number' &&
    Number.isFinite(basket.weeklyBudgetBrl) &&
    basket.weeklyBudgetBrl > 0;
  const hasProteinTarget =
    typeof basket.targetDailyProteinGrams === 'number' &&
    Number.isFinite(basket.targetDailyProteinGrams) &&
    basket.targetDailyProteinGrams > 0;
  const pantryCount = (basket.pantryItemsUsed ?? []).length;
  const savingsLabel =
    typeof options.accumulatedSavingsBrl === 'number' &&
    options.accumulatedSavingsBrl > 0
      ? formatBrl(options.accumulatedSavingsBrl)
      : null;

  return {
    title,
    headline,
    goalLabel,
    totalSpendLabel: formatBrl(basket.estimatedTotalBrl),
    budgetLabel: hasBudget ? formatBrl(basket.weeklyBudgetBrl!) : null,
    proteinLabel: `${formatDecimal1(basket.estimatedDailyProteinGrams)}g/dia`,
    proteinTargetLabel: hasProteinTarget
      ? `Meta: ${formatGrams(basket.targetDailyProteinGrams!)}/dia`
      : null,
    caloriesLabel: `${formatCalories(basket.estimatedDailyCalories)}/dia`,
    itemsCount: basket.shoppingList.length,
    pantryCount,
    savingsLabel,
    educationalNotice: resolveEducationalNotice(basket.notes),
  };
}

/**
 * Formata a Cesta Semanal ativa localmente por Setor do Mercado para envio no WhatsApp.
 */
export function formatLocalWhatsAppBasketText(
  basket: VisualCardBasketInput,
  options: VisualCardBuildOptions = {}
): string {
  const title = (options.title ?? '').trim() || 'Minha Cesta Semanal';
  const headline =
    (options.headline ?? '').trim() ||
    buildHeadlineFromMetrics(
      basket.estimatedDailyProteinGrams,
      basket.estimatedTotalBrl
    );
  const lines: string[] = [
    `*RendePrato — ${title}*`,
    `${headline} (~${formatCalories(basket.estimatedDailyCalories)}/dia)`,
    '',
    '*Lista de Compras por Setor*',
  ];

  for (const group of groupBasketItemsByMarketSection(basket.shoppingList)) {
    lines.push('', `[${group.sectionLabel}]`);
    for (const item of group.items) {
      lines.push(
        `- ${item.quantity}x ${item.name} (${item.unitLabel}) - ${formatBrl(item.totalPriceBrl)}`
      );
    }
  }

  const pantryUsed = basket.pantryItemsUsed ?? [];
  if (pantryUsed.length > 0) {
    lines.push('', '*Já na Despensa (custo R$ 0,00)*');
    for (const entry of pantryUsed) {
      lines.push(`- ${entry.name}: ${formatGrams(entry.availableGrams)}`);
    }
  }

  lines.push('', `_${resolveEducationalNotice(basket.notes)}_`);
  return lines.join('\n');
}

function drawRoundedBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
): void {
  if (typeof ctx.roundRect === 'function') {
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, radius);
    ctx.fill();
    return;
  }
  ctx.fillRect(x, y, width, height);
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return [];
  }
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

function drawMetricTile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  label: string,
  value: string,
  subtext: string | null
): void {
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  drawRoundedBox(ctx, x, y, width, height, 32);

  ctx.fillStyle = '#a7f3d0';
  ctx.font = '600 28px system-ui, -apple-system, sans-serif';
  ctx.fillText(label, x + 36, y + 58);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 50px system-ui, -apple-system, sans-serif';
  ctx.fillText(value, x + 36, y + 128);

  if (subtext) {
    ctx.fillStyle = '#ecfdf5';
    ctx.font = '500 24px system-ui, -apple-system, sans-serif';
    ctx.fillText(subtext, x + 36, y + 174);
  }
}

/**
 * Desenha o Card Visual (1080x1920, 9:16) em Canvas 2D nativo e gera um Blob PNG.
 */
export async function renderVisualCardPngBlob(
  model: VisualCardModel,
  createCanvas: () => HTMLCanvasElement = () => document.createElement('canvas')
): Promise<Blob> {
  const canvas = createCanvas();
  canvas.width = CARD_VISUAL_WIDTH;
  canvas.height = CARD_VISUAL_HEIGHT;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Não foi possível inicializar o Canvas 2D para gerar a imagem.');
  }

  const gradient = ctx.createLinearGradient(0, 0, CARD_VISUAL_WIDTH, CARD_VISUAL_HEIGHT);
  gradient.addColorStop(0, '#064e3b');
  gradient.addColorStop(0.55, '#047857');
  gradient.addColorStop(1, '#0f172a');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, CARD_VISUAL_WIDTH, CARD_VISUAL_HEIGHT);

  const paddingX = 80;
  const contentWidth = CARD_VISUAL_WIDTH - paddingX * 2;

  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  drawRoundedBox(ctx, paddingX, 96, 360, 62, 31);
  ctx.fillStyle = '#ecfdf5';
  ctx.font = '700 28px system-ui, -apple-system, sans-serif';
  ctx.fillText('RendePrato', paddingX + 32, 137);

  ctx.fillStyle = '#a7f3d0';
  ctx.font = '700 30px system-ui, -apple-system, sans-serif';
  ctx.fillText(`${model.goalLabel.toUpperCase()} • ${model.title}`, paddingX, 224);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 58px system-ui, -apple-system, sans-serif';
  const headlineLines = wrapCanvasText(ctx, model.headline, contentWidth).slice(0, 4);
  let cursorY = 304;
  for (const line of headlineLines) {
    ctx.fillText(line, paddingX, cursorY);
    cursorY += 74;
  }

  cursorY += 48;
  const tileGap = 28;
  const tileWidth = (contentWidth - tileGap) / 2;
  const tileHeight = 230;

  drawMetricTile(
    ctx,
    paddingX,
    cursorY,
    tileWidth,
    tileHeight,
    'GASTO ESTIMADO',
    model.totalSpendLabel,
    model.budgetLabel ? `de ${model.budgetLabel}` : `${model.itemsCount} itens na lista`
  );
  drawMetricTile(
    ctx,
    paddingX + tileWidth + tileGap,
    cursorY,
    tileWidth,
    tileHeight,
    'PROTEÍNA / DIA',
    model.proteinLabel,
    model.proteinTargetLabel ?? model.goalLabel
  );

  cursorY += tileHeight + tileGap;
  drawMetricTile(
    ctx,
    paddingX,
    cursorY,
    tileWidth,
    tileHeight,
    'CALORIAS / DIA',
    model.caloriesLabel,
    'Média da semana'
  );
  drawMetricTile(
    ctx,
    paddingX + tileWidth + tileGap,
    cursorY,
    tileWidth,
    tileHeight,
    model.savingsLabel ? 'ECONOMIA APLICADA' : 'DESPENSA USADA',
    model.savingsLabel ?? `${model.pantryCount} itens`,
    model.savingsLabel
      ? `${model.pantryCount} itens da despensa`
      : 'Descontados a R$ 0,00'
  );

  cursorY += tileHeight + 64;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
  drawRoundedBox(ctx, paddingX, cursorY, contentWidth, 240, 36);
  ctx.fillStyle = '#a7f3d0';
  ctx.font = '700 28px system-ui, -apple-system, sans-serif';
  ctx.fillText('RESUMO ECONÔMICO DA SEMANA', paddingX + 40, cursorY + 64);
  ctx.fillStyle = '#ffffff';
  ctx.font = '600 32px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    `${model.itemsCount} itens planejados${model.pantryCount > 0 ? ` • ${model.pantryCount} aproveitados da Despensa` : ''}`,
    paddingX + 40,
    cursorY + 132
  );
  if (model.savingsLabel) {
    ctx.fillStyle = '#a7f3d0';
    ctx.font = '600 28px system-ui, -apple-system, sans-serif';
    ctx.fillText(`Economia com Trocas Econômicas: ${model.savingsLabel}`, paddingX + 40, cursorY + 188);
  }

  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.font = '500 24px system-ui, -apple-system, sans-serif';
  const disclaimerLines = wrapCanvasText(ctx, model.educationalNotice, contentWidth).slice(0, 3);
  let footerY = CARD_VISUAL_HEIGHT - 160;
  for (const line of disclaimerLines) {
    ctx.fillText(line, paddingX, footerY);
    footerY += 36;
  }

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Falha ao converter o Card Visual para PNG.'));
        return;
      }
      resolve(blob);
    }, 'image/png');
  });
}

/**
 * Dispara o download de um Blob no navegador revogando o ObjectURL temporário ao final.
 */
export function triggerBlobDownload(
  blob: Blob,
  fileName: string,
  deps: BlobDownloadDeps = {}
): void {
  const urlApi = deps.urlApi ?? URL;
  const createAnchor =
    deps.createAnchor ?? (() => document.createElement('a'));
  const objectUrl = urlApi.createObjectURL(blob);

  try {
    const anchor = createAnchor();
    anchor.href = objectUrl;
    anchor.download = fileName;
    anchor.click();
  } finally {
    urlApi.revokeObjectURL(objectUrl);
  }
}

/**
 * Exporta o Card Visual PNG via compartilhamento nativo de arquivo (quando suportado)
 * ou download direto como fallback automático.
 */
export async function exportVisualCardPng(
  model: VisualCardModel,
  fileName: string = 'rendeprato-card-visual.png',
  deps: ExportVisualCardDeps = {}
): Promise<ExportVisualCardResult> {
  const blob = await renderVisualCardPngBlob(model, deps.createCanvas);
  const nav = deps.navigatorObj ?? (typeof navigator !== 'undefined' ? navigator : undefined);

  if (nav && typeof nav.share === 'function' && typeof File !== 'undefined') {
    const imageFile = new File([blob], fileName, { type: 'image/png' });
    const sharePayload: ShareData = {
      title: `RendePrato — ${model.title}`,
      text: model.headline,
      files: [imageFile],
    };
    const canShareFiles =
      typeof nav.canShare !== 'function' || nav.canShare(sharePayload);

    if (canShareFiles) {
      try {
        await nav.share(sharePayload);
        return { method: 'shared', fileName };
      } catch {
        // fallback para download direto se o usuário cancelar ou o navegador recusar arquivos
      }
    }
  }

  triggerBlobDownload(blob, fileName, deps);
  return { method: 'downloaded', fileName };
}

/**
 * Monta a URL pública canônica do Resumo Compartilhado na raiz do app (`/?share=<token>`).
 */
export function buildPublicShareUrl(
  shareToken: string,
  origin: string = typeof window !== 'undefined' ? window.location.origin : ''
): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  return `${cleanOrigin}/?share=${encodeURIComponent(shareToken.trim())}`;
}

/**
 * Monta link direto `wa.me` com o resumo já formatado em URI encoding.
 */
export function buildWhatsAppDirectUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

/**
 * Extrai o token de Resumo Compartilhado da query (`/?share=<token>`) ou de `/compartilhado/<token>`.
 */
export function parseShareTokenFromLocation(
  locationLike: Pick<Location, 'search' | 'pathname'> = window.location
): string | null {
  const params = new URLSearchParams(locationLike.search);
  const queryToken = params.get('share')?.trim();
  if (queryToken) {
    return queryToken;
  }

  const match = SHARED_PATH_REGEX.exec(locationLike.pathname);
  if (match?.[1]) {
    try {
      const pathToken = decodeURIComponent(match[1]).trim();
      return pathToken.length > 0 ? pathToken : null;
    } catch {
      return match[1].trim() || null;
    }
  }

  return null;
}

/**
 * Remove o marcador de compartilhamento da URL preservando outros parâmetros e sessão local.
 */
export function clearShareLocation(
  locationLike: Pick<Location, 'search' | 'pathname'> = window.location,
  historyObj: Pick<History, 'replaceState'> = window.history
): void {
  const params = new URLSearchParams(locationLike.search);
  params.delete('share');
  const nextPath = SHARED_PATH_REGEX.test(locationLike.pathname)
    ? '/'
    : locationLike.pathname || '/';
  const nextQuery = params.toString();
  const nextUrl = nextQuery ? `${nextPath}?${nextQuery}` : nextPath;
  historyObj.replaceState(null, '', nextUrl);
}
