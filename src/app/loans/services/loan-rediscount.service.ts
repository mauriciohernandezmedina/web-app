/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import {
  LoanRediscountObligationData,
  RediscountBatchClientRateChangeRequest,
  RediscountBatchClientRateChangeResult,
  RediscountBatchPayRequest,
  RediscountBatchPayResult,
  RediscountBatchRateChangeResult,
  RediscountClientRateChangeRequest,
  RediscountDueInstallmentItem,
  RediscountRateChangePreviewItem,
  RediscountRateChangeRequest
} from '../models/loan-rediscount.model';

export type LoanRediscountCommand = 'activate' | 'pay' | 'prepay' | 'changeRate' | 'changeClientRate';

export interface RediscountDueInstallmentsQuery {
  fundId?: number | null;
  productId?: number | null;
  fromDate?: string | null;
  toDate?: string | null;
  includeOverdue?: boolean | null;
  dateFormat?: string | null;
  locale?: string | null;
}

export interface RediscountRateChangePreviewQuery {
  fundId?: number | null;
  productId?: number | null;
  effectiveFromDate?: string | null;
  newFundingAnnualRate?: number | null;
  passToClient?: boolean | null;
  dateFormat?: string | null;
  locale?: string | null;
}

export interface RediscountClientRateChangePreviewQuery {
  fundId?: number | null;
  productId?: number | null;
  clientTypeId?: number | null;
  effectiveFromDate?: string | null;
  newClientAnnualRate?: number | null;
  dateFormat?: string | null;
  locale?: string | null;
}

@Injectable({
  providedIn: 'root'
})
export class LoanRediscountService {
  private readonly http = inject(HttpClient);

  getLoanRediscount(loanId: string | number): Observable<LoanRediscountObligationData> {
    return this.http.get<LoanRediscountObligationData>(`/loans/${loanId}/rediscount`);
  }

  executeLoanRediscountCommand(loanId: string | number, command: LoanRediscountCommand, payload: any): Observable<any> {
    const params = new HttpParams().set('command', command);
    return this.http.post(`/loans/${loanId}/rediscount`, payload, { params });
  }

  changeClientRate(loanId: string | number, payload: RediscountClientRateChangeRequest): Observable<any> {
    return this.executeLoanRediscountCommand(loanId, 'changeClientRate', payload);
  }

  undoRediscountTransaction(loanId: string | number, txId: number): Observable<any> {
    const params = new HttpParams().set('command', 'undo');
    return this.http.post(`/loans/${loanId}/rediscount/transactions/${txId}`, {}, { params });
  }

  getDueInstallments(params?: RediscountDueInstallmentsQuery): Observable<RediscountDueInstallmentItem[]> {
    return this.http.get<RediscountDueInstallmentItem[]>('/rediscount-obligations/due-installments', {
      params: this.buildHttpParams(params)
    });
  }

  batchPayInstallments(payload: RediscountBatchPayRequest): Observable<RediscountBatchPayResult> {
    return this.http.post<RediscountBatchPayResult>('/rediscount-obligations/batch-pay', payload);
  }

  previewBatchRateChange(params?: RediscountRateChangePreviewQuery): Observable<RediscountRateChangePreviewItem[]> {
    return this.http.get<RediscountRateChangePreviewItem[]>('/rediscount-obligations/rate-change-preview', {
      params: this.buildHttpParams(params)
    });
  }

  applyBatchRateChange(payload: RediscountRateChangeRequest): Observable<RediscountBatchRateChangeResult> {
    return this.http.post<RediscountBatchRateChangeResult>('/rediscount-obligations/batch-change-rate', payload);
  }

  previewBatchClientRateChange(
    params?: RediscountClientRateChangePreviewQuery
  ): Observable<RediscountRateChangePreviewItem[]> {
    return this.http.get<RediscountRateChangePreviewItem[]>('/rediscount-obligations/client-rate-change-preview', {
      params: this.buildHttpParams(params)
    });
  }

  applyBatchClientRateChange(
    payload: RediscountBatchClientRateChangeRequest
  ): Observable<RediscountBatchClientRateChangeResult> {
    return this.http.post<RediscountBatchClientRateChangeResult>(
      '/rediscount-obligations/batch-change-client-rate',
      payload
    );
  }

  private buildHttpParams(params?: object): HttpParams {
    let httpParams = new HttpParams();
    if (!params) {
      return httpParams;
    }
    for (const [
      key,
      value
    ] of Object.entries(params as Record<string, unknown>)) {
      if (value !== null && value !== undefined && value !== '') {
        httpParams = httpParams.set(key, String(value));
      }
    }
    return httpParams;
  }
}
