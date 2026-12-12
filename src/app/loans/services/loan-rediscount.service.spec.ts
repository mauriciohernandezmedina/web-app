/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { LoanRediscountService } from './loan-rediscount.service';
import {
  LoanRediscountObligationData,
  RediscountBatchClientRateChangeRequest,
  RediscountBatchPayRequest,
  RediscountClientRateChangeRequest,
  RediscountRateChangeRequest
} from '../models/loan-rediscount.model';

describe('LoanRediscountService', () => {
  let service: LoanRediscountService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        LoanRediscountService
      ]
    });
    service = TestBed.inject(LoanRediscountService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('calls GET /loans/:loanId/rediscount in getLoanRediscount', () => {
    const mockData: Partial<LoanRediscountObligationData> = {
      loanId: 42,
      loanAccountNo: '000000042',
      isRediscounted: true,
      obligationExists: true
    };

    let received: LoanRediscountObligationData | undefined;
    service.getLoanRediscount(42).subscribe((res) => {
      received = res;
    });

    const req = httpMock.expectOne('/loans/42/rediscount');
    expect(req.request.method).toBe('GET');
    req.flush(mockData);

    expect(received).toEqual(mockData);
  });

  it('calls POST /loans/:loanId/rediscount with command param in executeLoanRediscountCommand', () => {
    const commands: Array<'activate' | 'pay' | 'prepay' | 'changeRate' | 'changeClientRate'> = [
      'activate',
      'pay',
      'prepay',
      'changeRate',
      'changeClientRate'
    ];

    commands.forEach((command) => {
      const payload = { transactionDate: '2026-12-07', note: `cmd-${command}` };
      let response: any;

      service.executeLoanRediscountCommand(15, command, payload).subscribe((res) => {
        response = res;
      });

      const req = httpMock.expectOne((r) => r.url === '/loans/15/rediscount');
      expect(req.request.method).toBe('POST');
      expect(req.request.params.get('command')).toBe(command);
      expect(req.request.body).toEqual(payload);
      req.flush({ resourceId: 15 });

      expect(response).toEqual({ resourceId: 15 });
    });
  });

  it('calls POST /loans/:loanId/rediscount/transactions/:txId?command=undo in undoRediscountTransaction', () => {
    let response: any;
    service.undoRediscountTransaction(15, 99).subscribe((res) => {
      response = res;
    });

    const req = httpMock.expectOne((r) => r.url === '/loans/15/rediscount/transactions/99');
    expect(req.request.method).toBe('POST');
    expect(req.request.params.get('command')).toBe('undo');
    expect(req.request.body).toEqual({});
    req.flush({ resourceId: 99 });

    expect(response).toEqual({ resourceId: 99 });
  });

  it('calls GET /rediscount-obligations/due-installments omitting empty/null params and preserving false', () => {
    let response: any;
    service
      .getDueInstallments({
        fundId: 3,
        productId: null,
        fromDate: '',
        toDate: '2026-12-31',
        includeOverdue: false,
        dateFormat: 'yyyy-MM-dd',
        locale: 'en'
      })
      .subscribe((res) => {
        response = res;
      });

    const req = httpMock.expectOne((r) => r.url === '/rediscount-obligations/due-installments');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('fundId')).toBe('3');
    expect(req.request.params.has('productId')).toBe(false);
    expect(req.request.params.has('fromDate')).toBe(false);
    expect(req.request.params.get('toDate')).toBe('2026-12-31');
    expect(req.request.params.get('includeOverdue')).toBe('false');
    expect(req.request.params.get('dateFormat')).toBe('yyyy-MM-dd');
    expect(req.request.params.get('locale')).toBe('en');
    req.flush([]);

    expect(response).toEqual([]);
  });

  it('calls POST /rediscount-obligations/batch-pay in batchPayInstallments', () => {
    const payload: RediscountBatchPayRequest = {
      installmentIds: [
        101,
        102
      ],
      transactionDate: '2026-12-07',
      paymentTypeId: 1,
      referenceNumber: 'REM-2026-01',
      dateFormat: 'yyyy-MM-dd',
      locale: 'en'
    };

    let response: any;
    service.batchPayInstallments(payload).subscribe((res) => {
      response = res;
    });

    const req = httpMock.expectOne('/rediscount-obligations/batch-pay');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(payload);
    req.flush({ batchReference: 'REM-2026-01', installmentsCount: 2 });

    expect(response).toEqual({ batchReference: 'REM-2026-01', installmentsCount: 2 });
  });

  it('calls GET /rediscount-obligations/rate-change-preview with clean query params in previewBatchRateChange', () => {
    let response: any;
    service
      .previewBatchRateChange({
        fundId: 5,
        productId: undefined,
        effectiveFromDate: '2027-01-01',
        newFundingAnnualRate: 6.5,
        passToClient: false,
        dateFormat: 'yyyy-MM-dd',
        locale: 'en'
      })
      .subscribe((res) => {
        response = res;
      });

    const req = httpMock.expectOne((r) => r.url === '/rediscount-obligations/rate-change-preview');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('fundId')).toBe('5');
    expect(req.request.params.has('productId')).toBe(false);
    expect(req.request.params.get('effectiveFromDate')).toBe('2027-01-01');
    expect(req.request.params.get('newFundingAnnualRate')).toBe('6.5');
    expect(req.request.params.get('passToClient')).toBe('false');
    req.flush([]);

    expect(response).toEqual([]);
  });

  it('calls POST /rediscount-obligations/batch-change-rate in applyBatchRateChange', () => {
    const payload: RediscountRateChangeRequest = {
      fundId: 5,
      effectiveFromDate: '2027-01-01',
      newFundingAnnualRate: 6.5,
      passToClient: true,
      dateFormat: 'yyyy-MM-dd',
      locale: 'en'
    };

    let response: any;
    service.applyBatchRateChange(payload).subscribe((res) => {
      response = res;
    });

    const req = httpMock.expectOne('/rediscount-obligations/batch-change-rate');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(payload);
    req.flush({ updatedCount: 3 });

    expect(response).toEqual({ updatedCount: 3 });
  });

  it('calls POST /loans/:loanId/rediscount?command=changeClientRate in changeClientRate', () => {
    const payload: RediscountClientRateChangeRequest = {
      effectiveFromDate: '2027-01-01',
      newClientAnnualRate: 12.0,
      dateFormat: 'yyyy-MM-dd',
      locale: 'en'
    };

    let response: any;
    service.changeClientRate(42, payload).subscribe((res) => {
      response = res;
    });

    const req = httpMock.expectOne((r) => r.url === '/loans/42/rediscount');
    expect(req.request.method).toBe('POST');
    expect(req.request.params.get('command')).toBe('changeClientRate');
    expect(req.request.body).toEqual(payload);
    req.flush({ resourceId: 42 });

    expect(response).toEqual({ resourceId: 42 });
  });

  it('calls GET /rediscount-obligations/client-rate-change-preview with clean query params in previewBatchClientRateChange', () => {
    let response: any;
    service
      .previewBatchClientRateChange({
        fundId: 5,
        productId: null,
        clientTypeId: 12,
        effectiveFromDate: '2027-01-01',
        newClientAnnualRate: 12.0,
        dateFormat: 'yyyy-MM-dd',
        locale: 'en'
      })
      .subscribe((res) => {
        response = res;
      });

    const req = httpMock.expectOne((r) => r.url === '/rediscount-obligations/client-rate-change-preview');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('fundId')).toBe('5');
    expect(req.request.params.has('productId')).toBe(false);
    expect(req.request.params.get('clientTypeId')).toBe('12');
    expect(req.request.params.get('effectiveFromDate')).toBe('2027-01-01');
    expect(req.request.params.get('newClientAnnualRate')).toBe('12');
    req.flush([]);

    expect(response).toEqual([]);
  });

  it('calls POST /rediscount-obligations/batch-change-client-rate in applyBatchClientRateChange', () => {
    const payload: RediscountBatchClientRateChangeRequest = {
      fundId: 5,
      clientTypeId: 12,
      loanIds: [
        10,
        11
      ],
      effectiveFromDate: '2027-01-01',
      newClientAnnualRate: 12.0,
      dateFormat: 'yyyy-MM-dd',
      locale: 'en'
    };

    let response: any;
    service.applyBatchClientRateChange(payload).subscribe((res) => {
      response = res;
    });

    const req = httpMock.expectOne('/rediscount-obligations/batch-change-client-rate');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(payload);
    req.flush({ updatedCount: 2, skippedCount: 0, updatedLoanIds: [
        10,
        11
      ] });

    expect(response).toEqual({ updatedCount: 2, skippedCount: 0, updatedLoanIds: [
        10,
        11
      ] });
  });
});
