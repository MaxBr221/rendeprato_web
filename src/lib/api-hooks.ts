import { useMutation, useQuery } from '@tanstack/react-query';
import type {
  FindSubstitutionsRequest,
  FoodCategory,
  FoodResponse,
  FoodSubstitutionsResponse,
  PlanSimulationRequest,
  PlanSimulationResponse,
  WeeklyMealPlanRequest,
  WeeklyMealPlanResponse,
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
  weeklyMealPlan: (signature: string) =>
    ['meal-plan', signature] as const,
};

export function useFoodsQuery(
  category?: FoodCategory,
  excludedTags?: string[],
  enabled = true
) {
  return useQuery<FoodResponse[], ApiError>({
    queryKey: queryKeys.foods(category, excludedTags),
    queryFn: () => rendePratoApi.listFoods(category, excludedTags),
    enabled,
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

export function useWeeklyMealPlanQuery(
  request: WeeklyMealPlanRequest | null,
  signature: string,
  enabled = true
) {
  return useQuery<WeeklyMealPlanResponse, ApiError>({
    queryKey: queryKeys.weeklyMealPlan(signature),
    queryFn: () => rendePratoApi.generateWeeklyMealPlan(request!),
    enabled: enabled && request !== null && signature.length > 0,
    staleTime: Infinity,
    gcTime: 30 * 60 * 1000,
    retry: (failureCount, error) => error.kind !== 'network' && failureCount < 1,
  });
}

export function useSimulatePlanMutation() {
  return useMutation<PlanSimulationResponse, ApiError, PlanSimulationRequest>({
    mutationFn: (payload) => rendePratoApi.simulatePlan(payload),
  });
}
