/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { DatePipe, DecimalPipe } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNativeDateAdapter } from '@angular/material/core';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { BehaviorSubject, of } from 'rxjs';
import { AlertService } from 'app/core/alert/alert.service';
import { AuthenticationService } from 'app/core/authentication/authentication.service';
import { Dates } from 'app/core/utils/dates';
import { LoansService } from 'app/loans/loans.service';
import { PenaltyManagementService } from 'app/loans/services/penalty-management.service';
import { LoanProductService } from 'app/products/loan-products/services/loan-product.service';
import { SettingsService } from 'app/settings/settings.service';
import { MakeRepaymentComponent } from './make-repayment.component';

function buildRepaymentTemplate(overrides: Record<string, any> = {}): any {
  return {
    actionName: 'Make Repayment',
    amount: 500,
    principalPortion: 400,
    interestPortion: 100,
    feeChargesPortion: 0,
    penaltyChargesPortion: 0,
    currency: { code: 'HNL', name: 'Lempira', decimalPlaces: 2, displaySymbol: 'L' },
    paymentTypeOptions: [
      { id: 1, name: 'Transfer' }
    ],
    isInterestRecalculationEnabled: false,
    loanScheduleType: 'CUMULATIVE',
    isRediscounted: false,
    eligibleForExtraordinaryPrincipalPrepayment: true,
    extraordinaryPrepaymentIneligibleReason: null,
    nextInstallmentDueAmount: 500,
    outstandingPrincipalBalance: 5000,
    ...overrides
  };
}

describe('MakeRepaymentComponent — Extraordinary Principal Prepayment', () => {
  let fixture: ComponentFixture<MakeRepaymentComponent>;
  let component: MakeRepaymentComponent;
  let loanServiceMock: {
    submitLoanActionButton: jest.Mock;
    applyWorkingCapitalLoanActionCommand: jest.Mock;
  };
  let loanProductServiceMock: {
    isLoanProduct: boolean;
    isWorkingCapital: boolean;
    loanAccountPath: string;
    productType: BehaviorSubject<string>;
  };
  let penaltyManagementServiceMock: {
    loadPenalties: jest.Mock;
    waivePenalties: jest.Mock;
    toggleSelectAllPenalties: jest.Mock;
    togglePenaltySelection: jest.Mock;
    isPenaltySelected: jest.Mock;
    getPenaltyDisplayKey: jest.Mock;
  };
  let routerMock: { navigate: jest.Mock };

  async function createComponent(
    dataObjectOverrides: Record<string, any> = {},
    productOverrides: Partial<{ isLoanProduct: boolean; isWorkingCapital: boolean }> = {}
  ): Promise<void> {
    loanServiceMock = {
      submitLoanActionButton: jest.fn(() => of({})),
      applyWorkingCapitalLoanActionCommand: jest.fn(() => of({}))
    };
    loanProductServiceMock = {
      isLoanProduct: productOverrides.isLoanProduct ?? true,
      isWorkingCapital: productOverrides.isWorkingCapital ?? false,
      loanAccountPath: 'loans',
      productType: new BehaviorSubject<string>('loan')
    };
    penaltyManagementServiceMock = {
      loadPenalties: jest.fn(() => of([])),
      waivePenalties: jest.fn(() => of({})),
      toggleSelectAllPenalties: jest.fn(() => ({ selectAllPenalties: false, selectedPenalties: [] as number[] })),
      togglePenaltySelection: jest.fn(() => ({ selectAllPenalties: false, selectedPenalties: [] as number[] })),
      isPenaltySelected: jest.fn(() => false),
      getPenaltyDisplayKey: jest.fn((p: any) => p?.name ?? '')
    };
    routerMock = { navigate: jest.fn() };

    await TestBed.configureTestingModule({
      imports: [
        MakeRepaymentComponent,
        NoopAnimationsModule,
        TranslateModule.forRoot()
      ],
      providers: [
        provideNativeDateAdapter(),
        DatePipe,
        DecimalPipe,
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { params: { loanId: '42' } } }
        },
        { provide: Router, useValue: routerMock },
        { provide: LoansService, useValue: loanServiceMock },
        { provide: LoanProductService, useValue: loanProductServiceMock },
        { provide: PenaltyManagementService, useValue: penaltyManagementServiceMock },
        {
          provide: SettingsService,
          useValue: {
            businessDate: new Date(2026, 11, 15),
            dateFormat: 'dd MMMM yyyy',
            language: { code: 'es' },
            decimals: 2
          }
        },
        {
          provide: Dates,
          useValue: { formatDate: jest.fn(() => '15 December 2026') }
        },
        {
          provide: AlertService,
          useValue: { alert: jest.fn() }
        },
        {
          provide: AuthenticationService,
          useValue: {
            getCredentials: jest.fn(() => ({ permissions: ['ALL_FUNCTIONS'] }))
          }
        }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(MakeRepaymentComponent);
    component = fixture.componentInstance;
    component.dataObject = buildRepaymentTemplate(dataObjectOverrides);
    fixture.detectChanges();
  }

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('hides excess payment selector when transactionAmount <= nextInstallmentDueAmount', async () => {
    await createComponent({ amount: 500, nextInstallmentDueAmount: 500 });

    expect(component.showExtraordinaryPrepaymentOptions).toBe(false);
    expect(fixture.nativeElement.querySelector('[data-testid="excess-payment-panel"]')).toBeNull();
  });

  it('hides excess payment selector when eligibleForExtraordinaryPrincipalPrepayment is false', async () => {
    await createComponent({
      amount: 1200,
      nextInstallmentDueAmount: 500,
      eligibleForExtraordinaryPrincipalPrepayment: false,
      extraordinaryPrepaymentIneligibleReason:
        'error.msg.loan.extraordinary.prepayment.not.allowed.with.interest.recalculation'
    });

    expect(component.showExtraordinaryPrepaymentOptions).toBe(false);
    expect(fixture.nativeElement.querySelector('[data-testid="excess-payment-panel"]')).toBeNull();
  });

  it('hides excess payment selector when action is not repayment (e.g. Goodwill Credit)', async () => {
    await createComponent({
      actionName: 'Goodwill Credit',
      amount: 1200,
      nextInstallmentDueAmount: 500,
      eligibleForExtraordinaryPrincipalPrepayment: true
    });

    expect(component.isRepayment()).toBe(false);
    expect(component.showExtraordinaryPrepaymentOptions).toBe(false);
    expect(fixture.nativeElement.querySelector('[data-testid="excess-payment-panel"]')).toBeNull();
  });

  it('shows selector, calculates live excess principal, and shows rediscount notice only when isRediscounted is true', async () => {
    await createComponent({
      amount: 500,
      nextInstallmentDueAmount: 500,
      eligibleForExtraordinaryPrincipalPrepayment: true,
      isRediscounted: true
    });

    component.repaymentLoanForm?.controls.transactionAmount.setValue(1833.33);
    fixture.detectChanges();

    expect(component.showExtraordinaryPrepaymentOptions).toBe(true);
    expect(component.excessPaymentMode).toBe('ADVANCE_INSTALLMENTS');
    expect(component.estimatedExtraPrincipalAmount).toBe(1333.33);
    expect(fixture.nativeElement.querySelector('[data-testid="excess-payment-panel"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="rediscount-prepayment-notice"]')).toBeNull();

    component.onExcessPaymentModeChange('EXTRAORDINARY_PRINCIPAL');
    fixture.detectChanges();

    expect(component.isExtraordinaryPrincipalSelected).toBe(true);
    expect(component.prepaymentStrategy).toBe('REDUCE_TERM');
    expect(component.showRediscountNotice).toBe(true);
    expect(fixture.nativeElement.querySelector('[data-testid="estimated-extra-principal"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="rediscount-prepayment-notice"]')).not.toBeNull();
  });

  it('does not show rediscount notice when isRediscounted is false', async () => {
    await createComponent({
      amount: 1500,
      nextInstallmentDueAmount: 500,
      eligibleForExtraordinaryPrincipalPrepayment: true,
      isRediscounted: false
    });

    component.onExcessPaymentModeChange('EXTRAORDINARY_PRINCIPAL');
    fixture.detectChanges();

    expect(component.showRediscountNotice).toBe(false);
    expect(fixture.nativeElement.querySelector('[data-testid="rediscount-prepayment-notice"]')).toBeNull();
  });

  it('resets excessPaymentMode back to ADVANCE_INSTALLMENTS when amount drops to <= nextInstallmentDueAmount', async () => {
    await createComponent({
      amount: 1500,
      nextInstallmentDueAmount: 500,
      eligibleForExtraordinaryPrincipalPrepayment: true
    });

    component.onExcessPaymentModeChange('EXTRAORDINARY_PRINCIPAL');
    expect(component.excessPaymentMode).toBe('EXTRAORDINARY_PRINCIPAL');

    component.repaymentLoanForm?.controls.transactionAmount.setValue(500);
    fixture.detectChanges();

    expect(component.showExtraordinaryPrepaymentOptions).toBe(false);
    expect(component.excessPaymentMode).toBe('ADVANCE_INSTALLMENTS');
  });

  it('omits excessPaymentMode and prepaymentStrategy from payload when ADVANCE_INSTALLMENTS is selected', async () => {
    await createComponent({
      amount: 1500,
      nextInstallmentDueAmount: 500,
      eligibleForExtraordinaryPrincipalPrepayment: true
    });

    component.submit();

    expect(loanServiceMock.submitLoanActionButton).toHaveBeenCalledTimes(1);
    const payload = loanServiceMock.submitLoanActionButton.mock.calls[0][1];
    expect(payload.transactionAmount).toBe(1500);
    expect(payload.excessPaymentMode).toBeUndefined();
    expect(payload.prepaymentStrategy).toBeUndefined();
  });

  it('sends excessPaymentMode=EXTRAORDINARY_PRINCIPAL and prepaymentStrategy=REDUCE_TERM when selected', async () => {
    await createComponent({
      amount: 1500,
      nextInstallmentDueAmount: 500,
      eligibleForExtraordinaryPrincipalPrepayment: true
    });

    component.onExcessPaymentModeChange('EXTRAORDINARY_PRINCIPAL');
    component.submit();

    expect(loanServiceMock.submitLoanActionButton).toHaveBeenCalledTimes(1);
    const payload = loanServiceMock.submitLoanActionButton.mock.calls[0][1];
    expect(payload.transactionAmount).toBe(1500);
    expect(payload.excessPaymentMode).toBe('EXTRAORDINARY_PRINCIPAL');
    expect(payload.prepaymentStrategy).toBe('REDUCE_TERM');
  });

  it('sends excessPaymentMode=EXTRAORDINARY_PRINCIPAL and prepaymentStrategy=REDUCE_INSTALLMENT when selected', async () => {
    await createComponent({
      amount: 1500,
      nextInstallmentDueAmount: 500,
      eligibleForExtraordinaryPrincipalPrepayment: true
    });

    component.onExcessPaymentModeChange('EXTRAORDINARY_PRINCIPAL');
    component.onPrepaymentStrategyChange('REDUCE_INSTALLMENT');
    component.submit();

    expect(loanServiceMock.submitLoanActionButton).toHaveBeenCalledTimes(1);
    const payload = loanServiceMock.submitLoanActionButton.mock.calls[0][1];
    expect(payload.transactionAmount).toBe(1500);
    expect(payload.excessPaymentMode).toBe('EXTRAORDINARY_PRINCIPAL');
    expect(payload.prepaymentStrategy).toBe('REDUCE_INSTALLMENT');
  });
});
