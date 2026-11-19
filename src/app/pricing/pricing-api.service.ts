import {HttpClient, HttpParams} from '@angular/common/http';
import {inject, Injectable} from '@angular/core';
import {PricingBootstrap, PricingCell, PricingCourse, PricingEvent, PricingMatrix, PricingOffer, PricingPage, PricingProcess, PricingStatus, PricingUnit} from './pricing.types';

@Injectable({providedIn: 'root'})
export class PricingApi {
  readonly base = 'http://localhost:3000/pricing';
  private readonly http = inject(HttpClient);
  private params(values: Record<string, unknown>): HttpParams {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(values)) if (value != null && value !== '') params = params.set(key, String(value));
    return params;
  }
  bootstrap(processId?: string) {return this.http.get<PricingBootstrap>(`${this.base}/bootstrap`, {params: this.params({processId})});}
  saveParameters(process: PricingProcess) {return this.http.patch<PricingProcess>(`${this.base}/processes/${process.id}`, process);}
  saveOffer(offer: PricingOffer) {return this.http.patch<PricingOffer>(`${this.base}/offers/${offer.id}`, offer);}
  saveCourseStatus(course: PricingCourse, status: PricingStatus) {return this.http.patch<PricingCourse>(`${this.base}/courses/${course.id}`, {revision: course.revision, status});}
  simulate(offer: PricingOffer, unitId?: string) {return this.http.post<PricingMatrix>(`${this.base}/offers/${offer.id}/simulate`, {...offer, unitId});}
  matrix(offerId: string, source = 'working', unitId?: string) {return this.http.get<PricingMatrix>(`${this.base}/offers/${offerId}/matrix`, {params: this.params({source, unitId})});}
  units(offerId: string, values: Record<string, unknown>) {return this.http.get<PricingPage<PricingUnit>>(`${this.base}/offers/${offerId}/units`, {params: this.params(values)});}
  findUnits(search: string) {return this.http.get<PricingPage<PricingUnit>>(`${this.base}/units`, {params: this.params({search, pageSize: 20})});}
  saveLinks(offer: PricingOffer, groups: string[], units: string[], excluded: string[]) {return this.http.put<PricingOffer>(`${this.base}/offers/${offer.id}/units`, {revision: offer.revision, groupIds: groups, unitIds: units, excludedUnitIds: excluded});}
  overrideUnits(offer: PricingOffer, unitIds: string[], previousGeneral?: number, reset = false) {return this.http.patch<PricingOffer>(`${this.base}/offers/${offer.id}/unit-overrides`, {revision: offer.revision, unitIds, previousGeneral, reset});}
  transition(offer: PricingOffer, action: 'status' | 'publish' | 'revision', status?: string) {return this.http.post<PricingOffer>(`${this.base}/offers/${offer.id}/${action}`, {revision: offer.revision, status});}
  publishCourses(processId: string, courseIds: string[]) {return this.http.post<{published: number}>(`${this.base}/processes/${processId}/publish`, {courseIds});}
  events(offerId: string) {return this.http.get<PricingEvent[]>(`${this.base}/offers/${offerId}/events`);}
  note(offerId: string, text: string) {return this.http.post(`${this.base}/offers/${offerId}/notes`, {text});}
  createCourse(body: unknown) {return this.http.post(`${this.base}/courses`, body);}
  createOffer(body: unknown) {return this.http.post<PricingOffer>(`${this.base}/offers`, body);}
  preview(values: Record<string, unknown>) {return this.http.get<PricingPage<PricingCell & Record<string, any>>>(`${this.base}/preview`, {params: this.params(values)});}
  export(values: Record<string, unknown>) {return this.http.get(`${this.base}/export`, {params: this.params(values), responseType: 'blob'});}
  rate(principal: number, installments: number, payment: number) {return this.http.post<{rate: number; factor: number}>(`${this.base}/rate`, {principal, installments, payment});}
}
