/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { DatePipe, DecimalPipe } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { ActivatedRoute, Router } from '@angular/router';
import { FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { faEdit, faUndo } from '@fortawesome/free-solid-svg-icons';
import { TranslateModule } from '@ngx-translate/core';
import { BehaviorSubject, of } from 'rxjs';
import { AlertService } from 'app/core/alert/alert.service';
import { AuthenticationService } from 'app/core/authentication/authentication.service';
import { Dates } from 'app/core/utils/dates';
import { LoansService } from 'app/loans/loans.service';
import { OrganizationService } from 'app/organization/organization.service';
import { LoanProductService } from 'app/products/loan-products/services/loan-product.service';
import { SettingsService } from 'app/settings/settings.service';
import { ViewTransactionComponent } from './view-transaction.component';

function buildTransactionData(overrides: Record<string, any> = {}): any {
  return {
    id: 501,
    date: [
      2026,
      12,
      15
    ],
    amount: 1500,
    principalPortion: 1400,
    interestPortion: 100,
    feeChargesPortion: 0,
    penaltyChargesPortion: 0,
    currency: { code: 'HNL', name: 'Lempira', decimalPlaces: 2 },
    manuallyReversed: false,
    reversed: false,
    isExtraordinaryPrincipalPrepayment: false,
    type: {
      id: 2,
      code: 'loanTransactionType.repayment',
      value: 'Repayment',
      repayment: true,
      contra: false
    },
    ...overrides
  };
}

describe('ViewTransactionComponent — Extraordinary Principal Prepayment', () => {
  let fixture: ComponentFixture<ViewTransactionComponent>;
  let component: ViewTransactionComponent;

  async function createComponent(transactionOverrides: Record<string, any> = {}): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [
        ViewTransactionComponent,
        NoopAnimationsModule,
        TranslateModule.forRoot()
      ],
      providers: [
        DatePipe,
        DecimalPipe,
        {
          provide: ActivatedRoute,
          useValue: {
            data: of({ loansAccountTransaction: buildTransactionData(transactionOverrides) }),
            snapshot: { params: { clientId: '10', loanId: '42' } }
          }
        },
        { provide: Router, useValue: { navigate: jest.fn() } },
        {
          provide: LoanProductService,
          useValue: {
            isLoanProduct: true,
            isWorkingCapital: false,
            productType: new BehaviorSubject<string>('loan')
          }
        },
        {
          provide: LoansService,
          useValue: {
            executeLoansAccountTransactionsCommand: jest.fn(() => of({})),
            loanActionButtons: jest.fn(() => of({}))
          }
        },
        {
          provide: OrganizationService,
          useValue: { getPaymentTypesWithCode: jest.fn(() => of([])) }
        },
        {
          provide: SettingsService,
          useValue: {
            dateFormat: 'dd MMMM yyyy',
            language: { code: 'es' },
            decimals: 2
          }
        },
        Dates,
        { provide: AlertService, useValue: { alert: jest.fn() } },
        { provide: MatDialog, useValue: { open: jest.fn() } },
        {
          provide: AuthenticationService,
          useValue: {
            getCredentials: jest.fn(() => ({ permissions: ['ALL_FUNCTIONS'] }))
          }
        }
      ]
    }).compileComponents();

    const iconLibrary = TestBed.inject(FaIconLibrary);
    iconLibrary.addIcons(faEdit, faUndo);

    fixture = TestBed.createComponent(ViewTransactionComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('disables Edit and keeps Undo enabled when isExtraordinaryPrincipalPrepayment is true', async () => {
    await createComponent({ isExtraordinaryPrincipalPrepayment: true });

    expect(component.allowTransactionEdition(2)).toBe(false);
    expect(component.allowEdition).toBe(false);
    expect(component.allowUndo).toBe(true);
  });

  it('allows Edit and Undo on an ordinary repayment transaction', async () => {
    await createComponent({ isExtraordinaryPrincipalPrepayment: false });

    expect(component.allowTransactionEdition(2)).toBe(true);
    expect(component.allowEdition).toBe(true);
    expect(component.allowUndo).toBe(true);
  });

  it('continues to disallow Edit on non-editable transaction types (e.g. 20)', async () => {
    await createComponent({
      isExtraordinaryPrincipalPrepayment: false,
      type: {
        id: 20,
        code: 'loanTransactionType.chargeback',
        value: 'Chargeback',
        repayment: false,
        contra: false
      }
    });

    expect(component.allowTransactionEdition(20)).toBe(false);
    expect(component.allowEdition).toBe(false);
  });
});
