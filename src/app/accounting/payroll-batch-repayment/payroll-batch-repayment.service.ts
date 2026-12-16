/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import {
  PayrollBatchRepaymentRequest,
  PayrollBatchRepaymentResult,
  PayrollDueInstallmentItem,
  PayrollDueInstallmentsQuery
} from './payroll-batch-repayment.model';

@Injectable({
  providedIn: 'root'
})
export class PayrollBatchRepaymentService {
  private readonly http = inject(HttpClient);

  getDueInstallments(params?: PayrollDueInstallmentsQuery): Observable<PayrollDueInstallmentItem[]> {
    return this.http.get<PayrollDueInstallmentItem[]>('/payroll-repayments/due-installments', {
      params: this.buildHttpParams(params)
    });
  }

  batchRepay(payload: PayrollBatchRepaymentRequest): Observable<PayrollBatchRepaymentResult> {
    return this.http.post<PayrollBatchRepaymentResult>('/payroll-repayments/batch-repay', payload);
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
