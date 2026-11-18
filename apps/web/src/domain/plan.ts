/** A plan offered to companies. Prices are informative: billing happens outside the platform. */
export interface PlanInput {
  readonly name: string;
  /** Decimal string, e.g. "49.90". */
  readonly monthlyPrice: string;
  /** ISO 4217 code, e.g. USD. */
  readonly currency: string;
  readonly description: string;
  readonly isActive: boolean;
}

export interface Plan extends PlanInput {
  readonly id: string;
}
