import { describe, expect, it } from 'vitest';
import {
  GOAL_METADATA,
  calculateProteinPerReal,
  formatMarketSection,
  parseBrlInput,
} from './format';

describe('format helpers', () => {
  it('parses pt-BR and dot decimal prices cleanly', () => {
    expect(parseBrlInput('130,00')).toBe(130);
    expect(parseBrlInput('19.95')).toBe(19.95);
    expect(parseBrlInput('  7,9  ')).toBe(7.9);
    expect(parseBrlInput('0')).toBeNull();
    expect(parseBrlInput('-10')).toBeNull();
    expect(parseBrlInput('abc')).toBeNull();
  });

  it('normalizes market section display names from API', () => {
    expect(formatMarketSection('Acougue e Ovos')).toBe('Açougue e Ovos');
    expect(formatMarketSection('Laticinios')).toBe('Laticínios');
    expect(formatMarketSection('Hortifruti')).toBe('Hortifruti');
    expect(formatMarketSection('Mercearia')).toBe('Mercearia');
    expect(formatMarketSection('ACOUGUE_OVOS')).toBe('Açougue e Ovos');
  });

  it('calculates protein per real accurately', () => {
    // Peito de frango: 32g/100g em 1000g = 320g; R$ 20,00 => 16.0 g/R$
    expect(calculateProteinPerReal(32, 1000, 20)).toBe(16);
    expect(calculateProteinPerReal(32, 1000, 0)).toBe(0);
  });

  it('matches backend GoalType default protein targets', () => {
    expect(GOAL_METADATA.HIPERTROFIA.defaultDailyProteinGrams).toBe(130);
    expect(GOAL_METADATA.EMAGRECIMENTO.defaultDailyProteinGrams).toBe(100);
    expect(GOAL_METADATA.ECONOMIA_SAUDAVEL.defaultDailyProteinGrams).toBe(80);
  });
});
