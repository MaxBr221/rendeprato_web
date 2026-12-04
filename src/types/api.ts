/**
 * Contratos TypeScript alinhados aos DTOs Java e ao OpenAPI (/v3/api-docs) da rendeprato-api.
 */

export type FoodCategory =
  | 'PROTEINA'
  | 'LEGUMINOSA'
  | 'CARBOIDRATO'
  | 'VEGETAL'
  | 'FRUTA'
  | 'GORDURA_BOA';

export type MarketSection =
  | 'ACOUGUE_OVOS'
  | 'HORTIFRUTI'
  | 'MERCEARIA'
  | 'LATICINIOS';

export type GoalType =
  | 'HIPERTROFIA'
  | 'EMAGRECIMENTO'
  | 'ECONOMIA_SAUDAVEL';

export type UserRole = 'USER' | 'PROFESSIONAL' | 'ADMIN';

export interface UserProfileResponse {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  defaultWeeklyBudgetBrl: number | null;
  defaultGoal: GoalType | null;
  defaultDailyProteinTargetGrams: number | null;
  defaultExcludedTags: string[];
  createdAt: string;
}

export interface AuthTokenResponse {
  tokenType: string;
  accessToken: string;
  refreshToken: string;
  expiresInSeconds: number;
  user: UserProfileResponse;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  name: string;
  email: string;
  password: string;
}

export interface RefreshTokenRequest {
  refreshToken: string;
}

export interface UpdateUserProfileRequest {
  name: string;
  defaultWeeklyBudgetBrl?: number | null;
  defaultGoal?: GoalType | null;
  defaultDailyProteinTargetGrams?: number | null;
  defaultExcludedTags?: string[];
}

export interface FoodResponse {
  id: number;
  name: string;
  category: FoodCategory;
  marketSection: MarketSection;
  unitLabel: string;
  unitGrams: number;
  defaultPriceBrl: number;
  kcalPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
  fiberPer100g: number;
  proteinPerReal: number;
  restrictionTags: string[];
}

export interface PantryItemRequest {
  foodId: number;
  availableGrams: number;
}

export interface PantryItemUsedResponse {
  foodId: number;
  name: string;
  category: FoodCategory;
  availableGrams: number;
  totalProteinGrams: number;
  totalCalories: number;
}

export interface UserPantryItemResponse {
  foodId: number;
  foodName: string;
  category: FoodCategory;
  unitLabel: string;
  unitGrams: number;
  availableGrams: number;
  updatedAt: string;
}

export interface UpsertUserPantryRequest {
  items: PantryItemRequest[];
}

export interface PlanSimulationRequest {
  weeklyBudgetBrl: number;
  goal: GoalType;
  dailyProteinTargetGrams?: number | null;
  excludedTags?: string[];
  customPricesBrl?: Record<number, number>;
  pantryItems?: PantryItemRequest[];
  promotionalFoodIds?: number[];
}

export interface ShoppingBasketItemResponse {
  foodId: number;
  name: string;
  category: FoodCategory;
  /**
   * O backend serializa MarketSection.displayName() (ex: "Acougue e Ovos", "Hortifruti", "Mercearia", "Laticinios").
   */
  marketSection: string;
  quantity: number;
  unitLabel: string;
  unitPriceBrl: number;
  totalPriceBrl: number;
  totalProteinGrams: number;
  totalCalories: number;
}

export interface PlanSimulationResponse {
  goal: GoalType;
  weeklyBudgetBrl: number;
  estimatedTotalBrl: number;
  remainingBudgetBrl: number;
  targetDailyProteinGrams: number;
  estimatedDailyProteinGrams: number;
  estimatedDailyCalories: number;
  shoppingList: ShoppingBasketItemResponse[];
  pantryItemsUsed?: PantryItemUsedResponse[];
  notes: string[];
}

/**
 * Estrutura RFC 7807 (ProblemDetail) retornada pelo GlobalExceptionHandler do Spring Boot.
 */
export interface ProblemDetail {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
  errors?: string[];
}

export interface FindSubstitutionsRequest {
  sourceFoodId: number;
  sourceQuantity: number;
  sourceUnitPriceBrl?: number;
  sourceCategory?: FoodCategory;
  sourceTotalPriceBrl: number;
  sourceTotalProteinGrams: number;
  sourceTotalCalories: number;
  goal: GoalType;
  excludedTags?: string[];
  customPricesBrl?: Record<number, number>;
}

export interface FoodSubstitutionOptionResponse {
  foodId: number;
  name: string;
  category: FoodCategory;
  marketSection: string;
  suggestedQuantity: number;
  unitLabel: string;
  unitPriceBrl: number;
  totalPriceBrl: number;
  totalProteinGrams: number;
  totalCalories: number;
  savingsBrl: number;
  savingsPct: number;
  proteinDeltaGrams: number;
  caloriesDelta: number;
}

export interface FoodSubstitutionsResponse {
  sourceFoodId: number;
  options: FoodSubstitutionOptionResponse[];
}

export type MealIngredientSource = 'CESTA' | 'DESPENSA';

export interface MealIngredientRef {
  foodId: number;
  name: string;
  category: FoodCategory;
  source: MealIngredientSource;
  portionLabel: string;
}

export interface MealSlot {
  id: string;
  periodLabel: string;
  title: string;
  prepSummary: string;
  ingredients: MealIngredientRef[];
}

export interface MealDayPlan {
  dayKey: string;
  dayLabel: string;
  meals: MealSlot[];
}

export interface PrepBatchPlan {
  id: string;
  title: string;
  yieldLabel: string;
  estimatedMinutes: number;
  storageTip: string;
  steps: string[];
  ingredients: MealIngredientRef[];
}

export interface WeeklyMealPlanRequest {
  goal: GoalType;
  weeklyBudgetBrl: number;
  targetDailyProteinGrams: number;
  excludedTags?: string[];
  shoppingList: ShoppingBasketItemResponse[];
  pantryItemsUsed?: PantryItemUsedResponse[];
}

export interface WeeklyMealPlanResponse {
  goal: GoalType;
  source: 'API' | 'FALLBACK_LOCAL';
  educationalNote: string;
  days: MealDayPlan[];
  prepBatches: PrepBatchPlan[];
}

export interface UserFoodPriceItemRequest {
  foodId: number;
  priceBrl: number;
}

export interface UpsertUserFoodPricesRequest {
  items: UserFoodPriceItemRequest[];
}

export interface UserFoodPriceResponse {
  foodId: number;
  foodName: string;
  unitLabel: string;
  defaultPriceBrl: number;
  customPriceBrl: number;
  updatedAt: string;
}

export type WeeklyPlanStatus = 'ACTIVE' | 'COMPLETED';

export interface CreatePlanItemRequest {
  foodId: number;
  quantity: number;
  unitPriceBrl?: number | null;
}

export interface CreateWeeklyPlanRequest {
  title?: string | null;
  goal: GoalType;
  weeklyBudgetBrl: number;
  targetDailyProteinGrams?: number | null;
  excludedTags?: string[];
  items: CreatePlanItemRequest[];
  pantryItems?: PantryItemRequest[];
}

export interface WeeklyPlanSummaryResponse {
  id: number;
  title: string;
  status: WeeklyPlanStatus;
  goal: GoalType;
  weeklyBudgetBrl: number;
  estimatedTotalBrl: number;
  checkedItemsTotalBrl: number;
  remainingBudgetBrl: number;
  overBudget: boolean;
  totalItemsCount: number;
  checkedItemsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface WeeklyPlanItemResponse {
  id: number;
  foodId: number;
  name: string;
  category: FoodCategory;
  marketSection: string;
  quantity: number;
  unitLabel: string;
  unitPriceBrl: number;
  totalPriceBrl: number;
  totalProteinGrams: number;
  totalCalories: number;
  checked: boolean;
}

export interface WeeklyPlanDetailResponse {
  id: number;
  title: string;
  status: WeeklyPlanStatus;
  goal: GoalType;
  weeklyBudgetBrl: number;
  estimatedTotalBrl: number;
  checkedItemsTotalBrl: number;
  remainingBudgetBrl: number;
  overBudget: boolean;
  totalItemsCount: number;
  checkedItemsCount: number;
  targetDailyProteinGrams: number;
  estimatedDailyProteinGrams: number;
  estimatedDailyCalories: number;
  excludedTags: string[];
  items: WeeklyPlanItemResponse[];
  pantryItemsUsed: PantryItemUsedResponse[];
  notes: string[];
  createdAt: string;
  updatedAt: string;
}

export interface UpdatePlanItemMarketRequest {
  checked?: boolean | null;
  unitPriceBrl?: number | null;
  quantity?: number | null;
  saveAsCustomPrice?: boolean | null;
}

export interface UpdateWeeklyPlanStatusRequest {
  status: WeeklyPlanStatus;
}

export interface DuplicateWeeklyPlanRequest {
  title?: string | null;
}

export type FlyerMatchConfidence = 'HIGH' | 'MEDIUM' | 'LOW' | 'NONE';

export interface FlyerExtractedItemResponse {
  extractedProduct: string;
  extractedPriceBrl: number;
  extractedUnit: string;
  suggestedFoodId: number | null;
  suggestedFoodName: string | null;
  catalogUnitLabel: string | null;
  confidence: FlyerMatchConfidence;
}

export interface FlyerExtractionResponse {
  modelName: string;
  items: FlyerExtractedItemResponse[];
  suggestedCustomPricesBrl: Record<number, number>;
  suggestedPromotionalFoodIds: number[];
  notes: string[];
}

export interface ShareLinkResponse {
  shareToken: string;
  headline: string;
  notes: string[];
  createdAt: string;
}

export interface WhatsAppExportResponse {
  headline: string;
  text: string;
  notes: string[];
}

export interface SharedPlanRecipeIngredientResponse {
  foodId: number;
  foodName: string;
  portionNote: string;
}

export interface SharedPlanRecipeSectionResponse {
  title: string;
  scheduleLabel: string;
  prepMinutes: number;
  ingredients: SharedPlanRecipeIngredientResponse[];
  steps: string[];
}

export interface SharedPlanRecipeResponse {
  planId: number;
  mode: string;
  title: string;
  summary: string;
  storageTip: string;
  modelName: string;
  cached: boolean;
  sections: SharedPlanRecipeSectionResponse[];
  notes: string[];
  createdAt: string;
  updatedAt: string;
}

export interface SharedPlanResponse {
  title: string;
  goal: GoalType;
  headline: string;
  estimatedTotalBrl: number;
  estimatedDailyProteinGrams: number;
  estimatedDailyCalories: number;
  items: WeeklyPlanItemResponse[];
  pantryItemsUsed: PantryItemUsedResponse[];
  recipe: SharedPlanRecipeResponse | null;
  notes: string[];
}
