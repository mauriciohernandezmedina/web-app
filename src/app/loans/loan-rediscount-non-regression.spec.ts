/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectorRef, SimpleChange } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormBuilder } from '@angular/forms';
import { provideNativeDateAdapter } from '@angular/material/core';
import { MatDialog } from '@angular/material/dialog';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { IconsModule } from 'app/shared/icons.module';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { BehaviorSubject, of } from 'rxjs';
import { AuthenticationService } from 'app/core/authentication/authentication.service';
import { ErrorHandlerService } from 'app/core/error-handler/error-handler.service';
import { Dates } from 'app/core/utils/dates';
import { LoanProductAccountingStepComponent } from 'app/products/loan-products/loan-product-stepper/loan-product-accounting-step/loan-product-accounting-step.component';
import { LoanProductDetailsStepComponent } from 'app/products/loan-products/loan-product-stepper/loan-product-details-step/loan-product-details-step.component';
import { LoanProducts } from 'app/products/loan-products/loan-products';
import { LoanProductService } from 'app/products/loan-products/services/loan-product.service';
import { LoanProductWizardComponent } from 'app/products/loan-products/wizard/loan-product-wizard.component';
import { ProductsService } from 'app/products/products.service';
import { SettingsService } from 'app/settings/settings.service';
import { SystemService } from 'app/system/system.service';
import { LoansAccountTermsStepComponent } from './loans-account-stepper/loans-account-terms-step/loans-account-terms-step.component';
import { DisburseComponent } from './loans-view/loan-account-actions/disburse/disburse.component';
import { LoansViewComponent } from './loans-view/loans-view.component';
import { LoansService } from './loans.service';

describe('Loan Rediscount Non-Regression (Phase 1)', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  describe('LoanProductDetailsStepComponent', () => {
    function createDetailsStep(template: Record<string, unknown> = {}): LoanProductDetailsStepComponent {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          FormBuilder,
          Dates,
          DatePipe,
          { provide: Router, useValue: { navigate: jest.fn() } },
          {
            provide: LoanProductService,
            useValue: { isLoanProduct: true, isWorkingCapital: false, loanProductTypeLabel: 'Loan Product' }
          },
          { provide: SettingsService, useValue: { dateFormat: 'dd MMMM yyyy', language: { code: 'en' } } }
        ]
      });

      const component = TestBed.runInInjectionContext(() => new LoanProductDetailsStepComponent());
      component.loanProductsTemplate = {
        fundOptions: [
          { id: 1, name: 'Fondo Nacional' }
        ],
        ...template
      };
      component.ngOnInit();
      return component;
    }

    it('keeps fundId optional and omits rediscountFundingRate when isRediscounted is false', () => {
      const component = createDetailsStep();
      component.loanProductDetailsForm.patchValue({
        name: 'Standard Product',
        shortName: 'STDP'
      });

      expect(component.loanProductDetailsForm.get('isRediscounted')?.value).toBe(false);
      expect(component.loanProductDetailsForm.get('fundId')?.hasError('required')).toBe(false);
      expect(component.loanProductDetailsForm.get('rediscountSimultaneousByDefault')).toBeNull();
      expect(component.loanProductDetailsForm.valid).toBe(true);

      const details = component.loanProductDetails;
      expect('rediscountFundingRate' in details).toBe(false);
      expect('rediscountSimultaneousByDefault' in details).toBe(false);
    });

    it('clears conditional validators cleanly when toggling isRediscounted from true back to false', () => {
      const component = createDetailsStep();
      component.loanProductDetailsForm.patchValue({
        name: 'Toggle Product',
        shortName: 'TOGL',
        isRediscounted: true
      });

      expect(component.loanProductDetailsForm.get('fundId')?.hasError('required')).toBe(true);
      expect(component.loanProductDetailsForm.get('rediscountFundingRate')?.hasError('required')).toBe(true);
      expect(component.loanProductDetailsForm.valid).toBe(false);

      component.loanProductDetailsForm.patchValue({ isRediscounted: false });

      expect(component.loanProductDetailsForm.get('fundId')?.hasError('required')).toBe(false);
      expect(component.loanProductDetailsForm.get('rediscountFundingRate')?.hasError('required')).toBe(false);
      expect(component.loanProductDetailsForm.valid).toBe(true);
      expect('rediscountFundingRate' in component.loanProductDetails).toBe(false);
      expect('rediscountSimultaneousByDefault' in component.loanProductDetails).toBe(false);
    });
  });

  describe('LoanProductAccountingStepComponent', () => {
    function createAccountingStep(
      isRediscounted: boolean,
      templateExtras: Record<string, unknown> = {}
    ): LoanProductAccountingStepComponent {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          FormBuilder,
          { provide: Router, useValue: { navigate: jest.fn() } },
          { provide: TranslateService, useValue: { instant: (k: string) => k } },
          {
            provide: LoanProductService,
            useValue: { isLoanProduct: true, isWorkingCapital: false, loanProductTypeLabel: 'Loan Product' }
          }
        ]
      });

      const component = TestBed.runInInjectionContext(() => new LoanProductAccountingStepComponent());
      component.isRediscounted = isRediscounted;
      component.accountingRuleData = [
        'NONE',
        'CASH_BASED',
        'ACCRUAL_PERIODIC',
        'ACCRUAL_UPFRONT'
      ];
      component.loanProductsTemplate = {
        accountingRule: { id: 3 },
        accountingMappingOptions: {
          assetAccountOptions: [{ id: 10, name: 'Asset', glCode: '100' }],
          incomeAccountOptions: [{ id: 20, name: 'Income', glCode: '400' }],
          expenseAccountOptions: [{ id: 30, name: 'Expense', glCode: '500' }],
          liabilityAccountOptions: [{ id: 40, name: 'Liability', glCode: '200' }]
        },
        accountingMappings: {
          fundSourceAccount: { id: 10 },
          loanPortfolioAccount: { id: 10 },
          transfersInSuspenseAccount: { id: 10 },
          receivableInterestAccount: { id: 10 },
          receivableFeeAccount: { id: 10 },
          receivablePenaltyAccount: { id: 10 },
          interestOnLoanAccount: { id: 20 },
          incomeFromFeeAccount: { id: 20 },
          incomeFromPenaltyAccount: { id: 20 },
          incomeFromRecoveryAccount: { id: 20 },
          incomeFromChargeOffInterestAccount: { id: 20 },
          incomeFromChargeOffFeesAccount: { id: 20 },
          incomeFromChargeOffPenaltyAccount: { id: 20 },
          incomeFromGoodwillCreditInterestAccount: { id: 20 },
          incomeFromGoodwillCreditFeesAccount: { id: 20 },
          incomeFromGoodwillCreditPenaltyAccount: { id: 20 },
          writeOffAccount: { id: 30 },
          goodwillCreditAccount: { id: 30 },
          chargeOffExpenseAccount: { id: 30 },
          chargeOffFraudExpenseAccount: { id: 30 },
          overpaymentLiabilityAccount: { id: 40 }
        },
        ...templateExtras
      };
      component.ngOnInit();
      return component;
    }

    it('does not register rediscount GL account controls when isRediscounted is false', () => {
      const component = createAccountingStep(false);

      expect(component.loanProductAccountingForm.get('intermediationIncomeAccountId')).toBeNull();
      expect(component.loanProductAccountingForm.get('rediscountLiabilityAccountId')).toBeNull();
      expect(component.loanProductAccountingForm.get('rediscountInterestExpenseAccountId')).toBeNull();
      expect(component.loanProductAccountingForm.valid).toBe(true);

      const accounting = component.loanProductAccounting;
      expect('intermediationIncomeAccountId' in accounting).toBe(false);
      expect('rediscountLiabilityAccountId' in accounting).toBe(false);
      expect('rediscountInterestExpenseAccountId' in accounting).toBe(false);
    });

    it('adds and removes rediscount GL controls cleanly when isRediscounted toggles true -> false', () => {
      const component = createAccountingStep(true);

      expect(component.loanProductAccountingForm.get('intermediationIncomeAccountId')?.hasError('required')).toBe(true);
      expect(component.loanProductAccountingForm.get('rediscountLiabilityAccountId')?.hasError('required')).toBe(true);
      expect(component.loanProductAccountingForm.get('rediscountInterestExpenseAccountId')?.hasError('required')).toBe(
        true
      );
      expect(component.loanProductAccountingForm.valid).toBe(false);

      component.isRediscounted = false;
      component.ngOnChanges({ isRediscounted: new SimpleChange(true, false, false) });

      expect(component.loanProductAccountingForm.get('intermediationIncomeAccountId')).toBeNull();
      expect(component.loanProductAccountingForm.get('rediscountLiabilityAccountId')).toBeNull();
      expect(component.loanProductAccountingForm.get('rediscountInterestExpenseAccountId')).toBeNull();
      expect(component.loanProductAccountingForm.valid).toBe(true);
    });

    it('prefills rediscount GL controls from accountingMappings when isRediscounted is true', () => {
      const component = createAccountingStep(true, {
        accountingMappings: {
          fundSourceAccount: { id: 10 },
          loanPortfolioAccount: { id: 10 },
          transfersInSuspenseAccount: { id: 10 },
          receivableInterestAccount: { id: 10 },
          receivableFeeAccount: { id: 10 },
          receivablePenaltyAccount: { id: 10 },
          interestOnLoanAccount: { id: 20 },
          incomeFromFeeAccount: { id: 20 },
          incomeFromPenaltyAccount: { id: 20 },
          incomeFromRecoveryAccount: { id: 20 },
          incomeFromChargeOffInterestAccount: { id: 20 },
          incomeFromChargeOffFeesAccount: { id: 20 },
          incomeFromChargeOffPenaltyAccount: { id: 20 },
          incomeFromGoodwillCreditInterestAccount: { id: 20 },
          incomeFromGoodwillCreditFeesAccount: { id: 20 },
          incomeFromGoodwillCreditPenaltyAccount: { id: 20 },
          writeOffAccount: { id: 30 },
          goodwillCreditAccount: { id: 30 },
          chargeOffExpenseAccount: { id: 30 },
          chargeOffFraudExpenseAccount: { id: 30 },
          overpaymentLiabilityAccount: { id: 40 },
          intermediationIncomeAccount: { id: 21 },
          rediscountLiabilityAccount: { id: 41 },
          rediscountInterestExpenseAccount: { id: 31 }
        }
      });

      expect(component.loanProductAccountingForm.get('intermediationIncomeAccountId')?.value).toBe(21);
      expect(component.loanProductAccountingForm.get('rediscountLiabilityAccountId')?.value).toBe(41);
      expect(component.loanProductAccountingForm.get('rediscountInterestExpenseAccountId')?.value).toBe(31);
      expect(component.loanProductAccountingForm.valid).toBe(true);
    });
  });

  describe('LoanProductWizardComponent', () => {
    it('omits all rediscount fields from buildPayloadForSubmit when isRediscounted is false', () => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          FormBuilder,
          DatePipe,
          { provide: ProductsService, useValue: { createLoanProduct: jest.fn() } },
          {
            provide: LoanProductService,
            useValue: { loanProductPath: '/loanproducts', productType: { value: 'loan' }, isLoanProduct: true }
          },
          { provide: Router, useValue: { navigate: jest.fn() } },
          { provide: TranslateService, useValue: { instant: (k: string) => k } },
          {
            provide: SettingsService,
            useValue: { dateFormat: 'dd MMMM yyyy', language: { code: 'en' }, languageCode: 'en' }
          },
          { provide: LoanProducts, useClass: LoanProducts }
        ]
      });

      const component = TestBed.runInInjectionContext(() => new LoanProductWizardComponent());
      component.profileMode = 'personal';
      component.loanProductsTemplate = {
        currencyOptions: [{ code: 'COP' }],
        transactionProcessingStrategyOptions: [
          { code: LoanProducts.ADVANCED_PAYMENT_ALLOCATION_STRATEGY, name: 'Advanced Payment Allocation' }
        ]
      };
      component.ngOnInit();

      expect(component.isProductRediscounted).toBe(false);
      const payload = component.buildPayloadForSubmit();
      expect('isRediscounted' in payload).toBe(false);
      expect('rediscountFundingRate' in payload).toBe(false);
      expect('rediscountSimultaneousByDefault' in payload).toBe(false);
      expect('intermediationIncomeAccountId' in payload).toBe(false);
      expect('rediscountLiabilityAccountId' in payload).toBe(false);
      expect('rediscountInterestExpenseAccountId' in payload).toBe(false);
    });
  });

  describe('LoansAccountTermsStepComponent', () => {
    function createTermsStep(productTemplate: Record<string, unknown>): LoansAccountTermsStepComponent {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          FormBuilder,
          {
            provide: LoanProductService,
            useValue: { isLoanProduct: true, isWorkingCapital: false, loanProductTypeLabel: 'Loan Product' }
          },
          { provide: SettingsService, useValue: { maxFutureDate: new Date(2030, 0, 1) } },
          { provide: LoansService, useValue: { getPendingSimulationDraft: (): null => null } },
          { provide: ChangeDetectorRef, useValue: { markForCheck: jest.fn() } },
          { provide: ActivatedRoute, useValue: { snapshot: { params: {} } } }
        ]
      });

      const component = TestBed.runInInjectionContext(() => new LoansAccountTermsStepComponent());
      component.loansAccountProductTemplate = {
        principal: 10000,
        termFrequency: 12,
        termPeriodFrequencyType: { id: 2 },
        numberOfRepayments: 12,
        repaymentEvery: 1,
        repaymentFrequencyType: { id: 2 },
        amortizationType: { id: 1 },
        isEqualAmortization: false,
        interestType: { id: 0 },
        interestRatePerPeriod: 1,
        interestRateFrequencyType: { id: 2, value: 'Per month' },
        interestRateFrequencyTypeOptions: [
          { id: 2, value: 'Per month' },
          { id: 3, value: 'Per year' }
        ],
        interestCalculationPeriodType: { id: 1 },
        allowPartialPeriodInterestCalculation: true,
        transactionProcessingStrategyCode: 'mifos-standard-strategy',
        transactionProcessingStrategyOptions: [{ code: 'mifos-standard-strategy', name: 'Mifos standard' }],
        loanScheduleType: { code: 'CUMULATIVE', value: 'Cumulative' },
        currency: { code: 'COP', displaySymbol: '$' },
        product: {
          id: 1,
          enableDownPayment: false,
          enableIncomeCapitalization: false,
          enableBuyDownFee: false,
          allowAttributeOverrides: {
            repaymentEvery: true,
            interestType: true,
            amortizationType: true,
            interestCalculationPeriodType: true,
            inArrearsTolerance: true,
            transactionProcessingStrategyCode: true,
            graceOnPrincipalAndInterestPayment: true,
            graceOnArrearsAgeing: true
          }
        },
        ...productTemplate
      };
      component.ngOnInit();
      return component;
    }

    it('omits rediscountFundingRate from loansAccountTerms for standard loans', () => {
      const component = createTermsStep({ isRediscounted: false });

      expect(component.isRediscounted).toBe(false);
      expect(component.loansAccountTermsForm.get('rediscountFundingRate')).toBeNull();
      expect('rediscountFundingRate' in component.loansAccountTerms).toBe(false);
    });

    it('enforces 0 < rediscountFundingRate <= annualClientRate and computes margin when rediscounted', () => {
      const component = createTermsStep({
        isRediscounted: true,
        rediscountFundingRate: 7.0
      });

      expect(component.isRediscounted).toBe(true);
      expect(component.annualClientInterestRate).toBe(12); // 1% per month = 12% per year
      expect(component.rediscountMargin).toBe(5);
      expect(component.loansAccountTermsForm.get('rediscountFundingRate')?.valid).toBe(true);

      component.loansAccountTermsForm.get('rediscountFundingRate')?.setValue(12.5);
      expect(component.loansAccountTermsForm.get('rediscountFundingRate')?.hasError('exceedsClientRate')).toBe(true);

      component.loansAccountTermsForm.get('rediscountFundingRate')?.setValue(0);
      expect(component.loansAccountTermsForm.get('rediscountFundingRate')?.hasError('min')).toBe(true);
    });
  });

  describe('DisburseComponent', () => {
    let loansServiceMock: { loanActionButtons: jest.Mock; applyWorkingCapitalLoanAccountCommand: jest.Mock };

    function renderDisburse(dataObject: Record<string, unknown>): ComponentFixture<DisburseComponent> {
      loansServiceMock = {
        loanActionButtons: jest.fn().mockReturnValue(of({ resourceId: 77 })),
        applyWorkingCapitalLoanAccountCommand: jest.fn().mockReturnValue(of({ resourceId: 77 }))
      };

      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        imports: [
          DisburseComponent,
          NoopAnimationsModule,
          TranslateModule.forRoot()
        ],
        providers: [
          provideRouter([]),
          provideNativeDateAdapter(),
          { provide: Dates, useValue: { formatDate: (): string => '07 December 2026' } },
          DatePipe,
          DecimalPipe,
          { provide: ActivatedRoute, useValue: { snapshot: { params: { loanId: '77' } } } },
          { provide: LoansService, useValue: loansServiceMock },
          {
            provide: LoanProductService,
            useValue: { isLoanProduct: true, isWorkingCapital: false, productType: { value: 'loan' } }
          },
          {
            provide: SettingsService,
            useValue: {
              businessDate: new Date(2026, 11, 7),
              maxFutureDate: new Date(2030, 0, 1),
              dateFormat: 'dd MMMM yyyy',
              language: { code: 'en' },
              decimals: 2
            }
          },
          {
            provide: AuthenticationService,
            useValue: { getCredentials: () => ({ permissions: ['ALL_FUNCTIONS'] }) }
          }
        ]
      });

      const fixture = TestBed.createComponent(DisburseComponent);
      fixture.componentInstance.dataObject = {
        amount: 5000,
        availableDisbursementAmountWithOverApplied: 5000,
        currency: { code: 'COP', displaySymbol: '$', decimalPlaces: 2 },
        paymentTypeOptions: [{ id: 1, name: 'Cash' }],
        ...dataObject
      };
      fixture.detectChanges();
      return fixture;
    }

    it('does not render or send any rediscount toggle on disbursement (backend activates automatically)', () => {
      const fixture = renderDisburse({});
      const component = fixture.componentInstance;

      expect(component.disbursementLoanForm.get('rediscountSimultaneousDisbursement')).toBeNull();
      const toggles = fixture.nativeElement.querySelectorAll('mat-slide-toggle');
      expect(toggles.length).toBe(1); // Only "Show Payment Details"

      component.submit();
      expect(loansServiceMock.loanActionButtons).toHaveBeenCalledTimes(1);
      const sentPayload = loansServiceMock.loanActionButtons.mock.calls[0][2];
      expect('rediscountSimultaneousDisbursement' in sentPayload).toBe(false);
    });
  });

  describe('LoansViewComponent', () => {
    function renderLoansView(isRediscounted: boolean): ComponentFixture<LoansViewComponent> {
      const loanDetailsData = {
        id: 77,
        accountNo: '000000077',
        loanProductId: 5,
        loanProductName: isRediscounted ? 'Rediscount Loan' : 'Standard Loan',
        clientName: 'Jane Doe',
        clientAccountNo: '000000001',
        status: { active: true, value: 'Active', code: 'loanStatusType.active' },
        currency: { code: 'COP', displaySymbol: '$' },
        summary: { totalOutstanding: 1000, totalOverdue: 0 },
        transactions: [] as any[],
        isRediscounted
      };

      const routeStub = {
        data: new BehaviorSubject({ loanDetailsData }),
        params: new BehaviorSubject({ loanId: '77' }),
        snapshot: {
          params: { loanId: '77' },
          queryParamMap: convertToParamMap({})
        }
      };

      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        imports: [
          LoansViewComponent,
          NoopAnimationsModule,
          IconsModule,
          TranslateModule.forRoot()
        ],
        providers: [
          provideRouter([]),
          DatePipe,
          DecimalPipe,
          Dates,
          { provide: ActivatedRoute, useValue: routeStub },
          {
            provide: LoansService,
            useValue: {
              getLoanDataTables: jest.fn(() => of([])),
              getEntityDataTableChecks: jest.fn(() => of({ pageItems: [] })),
              saveLoanDisbursementDetailsData: jest.fn()
            }
          },
          {
            provide: SystemService,
            useValue: {
              getConfigurationByName: jest.fn(() => of({ value: 0 }))
            }
          },
          {
            provide: LoanProductService,
            useValue: {
              isLoanProduct: true,
              isWorkingCapital: false,
              productType: { value: 'loan' },
              initialize: jest.fn()
            }
          },
          {
            provide: SettingsService,
            useValue: {
              dateFormat: 'dd MMMM yyyy',
              decimals: '2',
              language: { code: 'en' }
            }
          },
          { provide: ErrorHandlerService, useValue: { handleError: jest.fn() } },
          { provide: MatDialog, useValue: { open: jest.fn() } },
          {
            provide: AuthenticationService,
            useValue: { getCredentials: () => ({ permissions: ['ALL_FUNCTIONS'] }) }
          }
        ]
      });

      const fixture = TestBed.createComponent(LoansViewComponent);
      fixture.detectChanges();
      return fixture;
    }

    it('does NOT render Rediscount tab link when loanDetailsData.isRediscounted is false', () => {
      const fixture = renderLoansView(false);
      const tabLinks = Array.from(fixture.nativeElement.querySelectorAll('a[mat-tab-link]')) as HTMLAnchorElement[];
      const rediscountTab = tabLinks.find(
        (a) => a.textContent?.includes('Rediscount') || a.href?.includes('rediscount')
      );

      expect(tabLinks.length).toBeGreaterThan(0);
      expect(rediscountTab).toBeUndefined();
    });

    it('renders Rediscount tab link when loanDetailsData.isRediscounted is true', () => {
      const fixture = renderLoansView(true);
      const tabLinks = Array.from(fixture.nativeElement.querySelectorAll('a[mat-tab-link]')) as HTMLAnchorElement[];
      const rediscountTab = tabLinks.find(
        (a) => a.textContent?.includes('Rediscount') || a.href?.includes('rediscount')
      );

      expect(rediscountTab).toBeDefined();
    });
  });
});
