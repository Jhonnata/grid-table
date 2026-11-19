import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pricingSeed} from './pricing-seed.mjs';
import {baseValues, calculate, impliedRate, linkedUnitIds, matrix, money, pmt, previewPage} from './pricing-domain.mjs';
import {validateOffer, validateParameters} from './pricing-api.mjs';

const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} ≠ ${expected}`);
test('matches CAPITAL!F96:W96 cached workbook values without intermediate rounding', () => {
  const db = pricingSeed(); const offer = db.pricingOffers.find(item => item.id === 'marketing-12');
  const result = matrix(db, offer);
  close(result.base.withoutDiscount, 1215.751914872);
  close(result.base.unitDiscount, 449.751914872);
  assert.equal(result.base.general, 766);
  const g = result.rows.find(item => item.code === 'G');
  close(g.cells.find(cell => cell.planId === 'f12-18').raw.finalInstallment, 560.54698425360971);
  close(g.cells.find(cell => cell.planId === 'f12-24').raw.finalInstallment, 432.69935667624918);
  close(result.rows.find(item => item.code === 'V').cells[0].raw.finalInstallment, 689.4);
  close(result.rows.find(item => item.code === 'A').cells.find(cell => cell.planId === 'f12-24').raw.finalInstallment, 367.79445317481179);
  close(result.rows.find(item => item.code === 'C').cells.find(cell => cell.planId === 'f12-18').raw.finalInstallment, 448.43758740288774);
});
test('preserves the different discount base for Empresa when annual adjustment is nonzero', () => {
  const db = pricingSeed(); const offer = {...db.pricingOffers[0], previousGeneral: 100};
  const params = {...db.pricingProcesses[0], annualAdjustment: .1};
  const standard = {id: 'standard', standard: true, installments: 12, monthlyRate: 0};
  close(baseValues(100, 12, params).general, 110);
  close(calculate(offer, params, params.agreements.find(item => item.code === 'V'), standard).raw.finalInstallment, 100);
  close(calculate(offer, params, params.agreements.find(item => item.code === 'A'), standard).raw.finalInstallment, 93.5);
});
test('reproduces the financing fields of the supplied LY_CUST sample', () => {
  const db = pricingSeed(); const params = db.pricingProcesses[0];
  const offer = {...db.pricingOffers[1], previousGeneral: 382.98};
  const value = calculate(offer, params, params.agreements[0], params.plans.find(plan => plan.id === 'f18-24'));
  assert.deepEqual([value.unitDiscount, value.specialDiscount, value.finalInstallment, value.grossInstallment, value.semester, value.financingGrant, value.serviceS, value.serviceM], [224.86, 0, 324.51, 549.37, 2746.86, 183.12, 3662.48, 732.50]);
});
test('supports zero interest, full scholarship and the RATE example', () => {
  close(pmt(0, 24, 12000), 500);
  close(impliedRate(655.32 * 12, 24, 406.5), .018019392557153395);
  assert.equal(money(2.345), 2.34); assert.equal(money(2.355), 2.36);
  const db = pricingSeed(); const result = matrix(db, db.pricingOffers[0]);
  assert.ok(result.rows.find(row => row.code === 'D100').cells.every(cell => cell.finalInstallment === 0));
  assert.throws(() => pmt(-.1, 24, 1000));
  assert.throws(() => impliedRate(1000, 10, 50));
  assert.throws(() => impliedRate(1000, 10, 1e20));
});
test('deduplicates groups, isolates unit overrides and paginates the expanded output', () => {
  const db = pricingSeed(); const offer = db.pricingOffers[1];
  assert.equal(linkedUnitIds({...offer, groupIds: ['partners', 'all']}, db.pricingUnits).length, 809);
  assert.equal(matrix(db, offer, {unitId: '9630'}).previousGeneral, 900);
  assert.equal(matrix(db, offer, {unitId: '20002'}).previousGeneral, 933);
  const page = previewPage(db, {processId: 'p2027s1', offerId: offer.id, page: 2, pageSize: 20});
  assert.equal(page.totalItems, 800 * 3 * 19); assert.equal(page.items.length, 20);
  assert.equal(new Set(page.items.map(row => row.id)).size, 20);
  assert.equal(page.items[0].period, '31.0');
});
test('published snapshots retain pricing when process rules change', () => {
  const db = pricingSeed(); const offer = db.pricingOffers.find(item => item.id === 'maturidade-12');
  const before = matrix(db, offer).rows[0].cells[0].finalInstallment;
  db.pricingProcesses[0].annualAdjustment = .2;
  assert.equal(matrix(db, offer).rows[0].cells[0].finalInstallment, before);
  offer.status = 'draft';
  assert.equal(matrix(db, offer).rows[0].cells[0].finalInstallment, 708);
  assert.equal(matrix(db, offer, {source: 'published'}).rows[0].cells[0].finalInstallment, before);
});
test('validates parameters and mutable offer fields', () => {
  const db = pricingSeed(); const process = db.pricingProcesses[0];
  assert.throws(() => validateParameters({...process, annualAdjustment: null}, process));
  assert.throws(() => validateOffer({previousGeneral: -1}, db.pricingOffers[0], db));
  assert.throws(() => validateOffer({curriculum: '=CMD()'}, db.pricingOffers[0], db));
  assert.throws(() => validateOffer({planIds: ['missing']}, db.pricingOffers[0], db));
  assert.throws(() => validateOffer({agreementOverrides: {G: .1}}, db.pricingOffers[0], db));
});
