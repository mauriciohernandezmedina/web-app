/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { Injectable, inject } from '@angular/core';
import { ActivatedRouteSnapshot, Resolve } from '@angular/router';
import { Observable } from 'rxjs';
import { LoanRediscountObligationData } from '../models/loan-rediscount.model';
import { LoanRediscountService } from '../services/loan-rediscount.service';

@Injectable({
  providedIn: 'root'
})
export class LoanRediscountResolver implements Resolve<LoanRediscountObligationData> {
  private readonly loanRediscountService = inject(LoanRediscountService);

  resolve(route: ActivatedRouteSnapshot): Observable<LoanRediscountObligationData> {
    const loanId = route.paramMap.get('loanId') || route.parent?.paramMap.get('loanId');
    return this.loanRediscountService.getLoanRediscount(loanId);
  }
}
