import {IGridRow} from '../../../../grid-table/src/index';

export type PricingStatus = 'draft' | 'in-progress' | 'published';
export interface Agreement {code: string; name: string; discount: number; basis: 'current' | 'previous'; active: boolean;}
export interface FinancingPlan {id: string; name: string; baseInstallments?: number; installments: number; monthlyRate: number; active?: boolean; standard?: boolean;}
export interface PricingProcess {id: string; code: string; name: string; year: number; period: number; revision: number; annualAdjustment: number; grossUpRate: number; agreements: Agreement[]; plans: FinancingPlan[];}
export interface PricingOffer extends IGridRow {
  id: string; processId: string; courseId: string; curriculum: string; modality: string; durationMonths: number; standardInstallments: number;
  paymentMethod: string; previousGeneral: number; general: number; withoutDiscount: number; status: PricingStatus; revision: number;
  publicationVersion: number; publishedAt: string | null; treatAsPresential: boolean; planIds: string[]; groupIds: string[];
  unitIds: string[]; excludedUnitIds: string[]; unitOverrides: Record<string, {previousGeneral: number}>; agreementOverrides: Record<string, number>;
  unitCount: number; overrideCount: number; plansLabel: string; resolvedGroupIds?: string[];
}
export interface PricingCourse extends IGridRow {id: string; code: string; name: string; area: string; offers: PricingOffer[]; status: PricingStatus; revision: number; curriculumCount: number;}
export interface UnitGroup {id: string; name: string; count: number;}
export interface PricingBootstrap {process: PricingProcess; processes: Pick<PricingProcess, 'id' | 'code' | 'name'>[]; courses: PricingCourse[]; groups: UnitGroup[]; stats: {offers: number; draft: number; inProgress: number; published: number};}
export interface PricingUnit extends IGridRow {id: string; code: string; name: string; groups: string[]; previousGeneral?: number; general?: number; personalized?: boolean;}
export interface PricingPage<T> {items: T[]; totalItems: number; page: number; pageSize: number;}
export interface PricingCell {
  agreementCode: string; agreementName: string; planId: string; installments: number; monthlyRate: number; previousGeneral: number;
  general: number; withoutDiscount: number; unitDiscount: number; specialDiscount: number; finalInstallment: number;
  principal: number; financedTotal: number; interestTotal: number; financingGrant: number; grossInstallment: number;
  semester: number; serviceS: number; serviceM: number; discountBase: number; rate: number;
}
export interface MatrixRow {id: string; code: string; name: string; basis: string; discount: number; inherited: boolean; cells: PricingCell[];}
export interface PricingMatrix {offerId: string; unitId: string | null; origin: string; previousGeneral: number; plans: FinancingPlan[]; rows: MatrixRow[]; base: {general: number; withoutDiscount: number; unitDiscount: number; grossTotal: number};}
export interface PricingEvent {id: string; kind: string; author: string; text: string; detail?: string; createdAt: string;}
