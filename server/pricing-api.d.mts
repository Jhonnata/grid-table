export interface PricingDatabase {
  data: Record<string, any>;
  write(): Promise<void>;
}

export type PricingHandler = (req: any, res: any) => Promise<boolean>;

export function createPricingHandler(database: PricingDatabase): PricingHandler;
export function validateParameters(body: any, current: any): any;
export function validateOffer(body: any, current: any, db: any): any;
