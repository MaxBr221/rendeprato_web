import { describe, expect, it, vi } from 'vitest';
import {
  buildPublicShareUrl,
  buildVisualCardModel,
  buildWhatsAppDirectUrl,
  clearShareLocation,
  exportVisualCardPng,
  formatLocalWhatsAppBasketText,
  parseShareTokenFromLocation,
  renderVisualCardPngBlob,
} from './share-export';
import type { PlanSimulationResponse } from '../types/api';

const SAMPLE_BASKET: PlanSimulationResponse = {
  goal: 'HIPERTROFIA',
  weeklyBudgetBrl: 150,
  estimatedTotalBrl: 124.5,
  remainingBudgetBrl: 25.5,
  targetDailyProteinGrams: 130,
  estimatedDailyProteinGrams: 134.2,
  estimatedDailyCalories: 2180,
  shoppingList: [
    {
      foodId: 11,
      name: 'Arroz branco tipo 1 cru',
      category: 'CARBOIDRATO',
      marketSection: 'MERCEARIA',
      quantity: 2,
      unitLabel: 'pacote 1 kg',
      unitPriceBrl: 6.5,
      totalPriceBrl: 13,
      totalProteinGrams: 144,
      totalCalories: 7160,
    },
    {
      foodId: 1,
      name: 'Peito de frango sem pele',
      category: 'PROTEINA',
      marketSection: 'ACOUGUE_OVOS',
      quantity: 3,
      unitLabel: '1 kg',
      unitPriceBrl: 21.9,
      totalPriceBrl: 65.7,
      totalProteinGrams: 960,
      totalCalories: 4770,
    },
  ],
  pantryItemsUsed: [
    {
      foodId: 8,
      name: 'Proteína de soja texturizada',
      category: 'PROTEINA',
      availableGrams: 300,
      totalProteinGrams: 150,
      totalCalories: 1008,
    },
  ],
  notes: [
    'Planejamento economico e educativo baseado em valores nutricionais de referencia (nao substitui acompanhamento de nutricionista).',
  ],
};

function createFakeCanvas(onBlob?: (canvas: HTMLCanvasElement) => void) {
  const fillTextCalls: string[] = [];
  const context = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    createLinearGradient: () => ({
      addColorStop: vi.fn(),
    }),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    beginPath: vi.fn(),
    roundRect: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    fillText: vi.fn((text: string) => {
      fillTextCalls.push(String(text));
    }),
    measureText: vi.fn((text: string) => ({ width: String(text).length * 14 })),
  } as unknown as CanvasRenderingContext2D;

  const canvas = {
    width: 0,
    height: 0,
    getContext: vi.fn(() => context),
    toBlob: vi.fn((cb: BlobCallback, type?: string) => {
      onBlob?.(canvas);
      cb(new Blob(['fake-png-bytes'], { type: type ?? 'image/png' }));
    }),
  } as unknown as HTMLCanvasElement;

  return { canvas, context, fillTextCalls };
}

describe('Card Visual e formatador local para WhatsApp', () => {
  it('builds a Card Visual summary with headline, goal, macros, protein target, pantry count, savings, and educational disclaimer', () => {
    const model = buildVisualCardModel(
      {
        ...SAMPLE_BASKET,
        targetDailyProteinGrams: 130,
      },
      {
        title: 'Semana Hipertrofia',
        accumulatedSavingsBrl: 18.4,
      }
    );

    expect(model.title).toBe('Semana Hipertrofia');
    expect(model.goalLabel).toBe('Hipertrofia');
    expect(model.headline).toMatch(/134,2g proteína\/dia gastando R\$\s*124,50/i);
    expect(model.totalSpendLabel).toMatch(/R\$\s*124,50/);
    expect(model.budgetLabel).toMatch(/R\$\s*150,00/);
    expect(model.proteinLabel).toBe('134,2g/dia');
    expect(model.proteinTargetLabel).toBe('Meta: 130g/dia');
    expect(model.caloriesLabel).toBe('2.180 kcal/dia');
    expect(model.itemsCount).toBe(2);
    expect(model.pantryCount).toBe(1);
    expect(model.savingsLabel).toMatch(/R\$\s*18,40/);
    expect(model.educationalNotice).toMatch(/n[aã]o substitui acompanhamento de nutricionista/i);
  });

  it('formats local WhatsApp text grouped in canonical Setor do Mercado order with pantry and educational note', () => {
    const text = formatLocalWhatsAppBasketText(SAMPLE_BASKET, {
      title: 'Minha Cesta Semanal',
    });

    expect(text).toContain('*RendePrato — Minha Cesta Semanal*');
    expect(text).toContain('134,2g proteína/dia gastando');
    expect(text).toContain('[Açougue e Ovos]');
    expect(text).toContain('[Mercearia]');
    expect(text.indexOf('[Açougue e Ovos]')).toBeLessThan(text.indexOf('[Mercearia]'));
    expect(text).toContain('3x Peito de frango sem pele (1 kg)');
    expect(text).toContain('*Já na Despensa (custo R$ 0,00)*');
    expect(text).toContain('Proteína de soja texturizada: 300g');
    expect(text).toMatch(/nutricionista/i);
  });

  it('renders a 1080x1920 PNG Blob using Canvas 2D with card metrics and disclaimer', async () => {
    const model = buildVisualCardModel(SAMPLE_BASKET);
    const { canvas, fillTextCalls } = createFakeCanvas();

    const blob = await renderVisualCardPngBlob(model, () => canvas);

    expect(canvas.width).toBe(1080);
    expect(canvas.height).toBe(1920);
    expect(blob.type).toBe('image/png');
    expect(fillTextCalls.join(' ')).toContain('RendePrato');
    expect(fillTextCalls.join(' ')).toContain('134,2g/dia');
    expect(fillTextCalls.join(' ')).toMatch(/nutricionista/i);
  });

  it('uses native navigator.share when files are supported and falls back to PNG download with ObjectURL cleanup on cancel or unsupported', async () => {
    const model = buildVisualCardModel(SAMPLE_BASKET);
    const { canvas } = createFakeCanvas();
    const anchor = {
      href: '',
      download: '',
      click: vi.fn(),
    } as unknown as HTMLAnchorElement;
    const createObjectURL = vi.fn(() => 'blob:card-preview-1');
    const revokeObjectURL = vi.fn();

    const shareSuccess = vi.fn(async () => undefined);
    const canShareYes = vi.fn(() => true);

    const sharedOutcome = await exportVisualCardPng(model, 'rendeprato-card.png', {
      createCanvas: () => canvas,
      navigatorObj: {
        share: shareSuccess,
        canShare: canShareYes,
      },
      createAnchor: () => anchor,
      urlApi: { createObjectURL, revokeObjectURL },
    });

    expect(sharedOutcome).toEqual({ method: 'shared', fileName: 'rendeprato-card.png' });
    expect(shareSuccess).toHaveBeenCalledTimes(1);
    expect(anchor.click).not.toHaveBeenCalled();

    const shareRejected = vi.fn(async () => {
      throw new DOMException('Share cancelled', 'AbortError');
    });
    const fallbackOutcome = await exportVisualCardPng(model, 'rendeprato-card.png', {
      createCanvas: () => canvas,
      navigatorObj: {
        share: shareRejected,
        canShare: canShareYes,
      },
      createAnchor: () => anchor,
      urlApi: { createObjectURL, revokeObjectURL },
    });

    expect(fallbackOutcome).toEqual({ method: 'downloaded', fileName: 'rendeprato-card.png' });
    expect(anchor.download).toBe('rendeprato-card.png');
    expect(anchor.href).toBe('blob:card-preview-1');
    expect(anchor.click).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:card-preview-1');
  });

  it('builds canonical /?share=<token> public URLs and wa.me deep links', () => {
    expect(buildPublicShareUrl('tok_abc-123', 'https://app.rendeprato.com.br')).toBe(
      'https://app.rendeprato.com.br/?share=tok_abc-123'
    );
    expect(buildWhatsAppDirectUrl('Olá RendePrato!')).toBe(
      'https://wa.me/?text=Ol%C3%A1%20RendePrato!'
    );
  });

  it('parses share tokens from /?share=<token> and /compartilhado/<token> and clears location without losing other query params', () => {
    expect(parseShareTokenFromLocation({ search: '?share=tok_123', pathname: '/' })).toBe(
      'tok_123'
    );
    expect(
      parseShareTokenFromLocation({ search: '', pathname: '/compartilhado/tok_path_456/' })
    ).toBe('tok_path_456');
    expect(parseShareTokenFromLocation({ search: '?share=   ', pathname: '/' })).toBeNull();

    const replaceState = vi.fn();
    clearShareLocation(
      { search: '?share=tok_123&utm=stories', pathname: '/' },
      { replaceState }
    );
    expect(replaceState).toHaveBeenCalledWith(null, '', '/?utm=stories');

    const replacePathState = vi.fn();
    clearShareLocation(
      { search: '', pathname: '/compartilhado/tok_path_456' },
      { replaceState: replacePathState }
    );
    expect(replacePathState).toHaveBeenCalledWith(null, '', '/');
  });
});
