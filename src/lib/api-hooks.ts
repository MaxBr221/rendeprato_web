import { useMutation, useQuery } from '@tanstack/react-query';
import type {
  FindSubstitutionsRequest,
  FoodCategory,
  FoodResponse,
  FoodSubstitutionsResponse,
  PlanSimulationRequest,
  PlanSimulationResponse,
} from '../types/api';
import { ApiError, rendePratoApi } from './api-client';
import { normalizeExclusionTags } from './format';

function normalizeTagsKey(excludedTags?: string[]): string {
  return normalizeExclusionTags(excludedTags).sort().join(',');
}

export const queryKeys = {
  foods: (category?: FoodCategory, excludedTags?: string[]) =>
    ['foods', category ?? 'ALL', normalizeTagsKey(excludedTags)] as const,
  bestProteinValue: ['foods', 'best-protein-value'] as const,
  substitutions: (request: FindSubstitutionsRequest | null) =>
    request
      ? ([
          'substitutions',
          request.sourceFoodId,
          request.sourceQuantity,
          request.sourceUnitPriceBrl ?? null,
          request.sourceCategory ?? 'ANY',
          request.sourceTotalPriceBrl,
          request.sourceTotalProteinGrams,
          request.sourceTotalCalories,
          request.goal,
          normalizeTagsKey(request.excludedTags),
          Object.entries(request.customPricesBrl ?? {})
            .sort(([a], [b]) => Number(a) - Number(b))
            .map(([id, price]) => `${id}:${price}`)
            .join(','),
        ] as const)
      : (['substitutions', 'none'] as const),
};

export function useFoodsQuery(category?: FoodCategory, excludedTags?: string[]) {
  return useQuery<FoodResponse[], ApiError>({
    queryKey: queryKeys.foods(category, excludedTags),
    queryFn: () => rendePratoApi.listFoods(category, excludedTags),
    staleTime: 5 * 60 * 1000,
    retry: (failureCount, error) => error.kind !== 'network' && failureCount < 1,
  });
}

export function useBestProteinValueQuery() {
  return useQuery<FoodResponse[], ApiError>({
    queryKey: queryKeys.bestProteinValue,
    queryFn: () => rendePratoApi.bestProteinValue(),
    staleTime: 5 * 60 * 1000,
    retry: (failureCount, error) => error.kind !== 'network' && failureCount < 1,
  });
}

export function useSubstitutionsQuery(request: FindSubstitutionsRequest | null) {
  return useQuery<FoodSubstitutionsResponse, ApiError>({
    queryKey: queryKeys.substitutions(request),
    queryFn: () => rendePratoApi.findCheaperSubstitutions(request!),
    enabled: request !== null,
    staleTime: 60 * 1000,
    retry: (failureCount, error) => error.kind !== 'network' && failureCount < 1,
  });
}

export function useSimulatePlanMutation() {
  return useMutation<PlanSimulationResponse, ApiError, PlanSimulationRequest>({
    mutationFn: (payload) => rendePratoApi.simulatePlan(payload),
  });
}
