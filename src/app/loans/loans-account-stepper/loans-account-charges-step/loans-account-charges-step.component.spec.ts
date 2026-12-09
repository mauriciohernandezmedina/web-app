jest.mock('jspdf', () => ({
  __esModule: true,
  default: jest.fn(),
  jsPDF: jest.fn()
}));
jest.mock('jspdf-autotable', () => ({
  __esModule: true,
  default: jest.fn()
}));

import { ChangeDetectorRef, SimpleChange } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';

import { Dates } from 'app/core/utils/dates';
import { SettingsService } from 'app/settings/settings.service';
import { LoansService } from 'app/loans/loans.service';
import { LoanProductService } from 'app/products/loan-products/services/loan-product.service';
import { EditLoansAccountComponent } from '../../edit-loans-account/edit-loans-account.component';
import { LoansAccountChargesStepComponent } from './loans-account-charges-step.component';

describe('LoansAccountChargesStepComponent (modification charge preservation)', () => {
  let component: LoansAccountChargesStepComponent;
  let dialogMock: { open: jest.Mock };
  let cdrMock: { markForCheck: jest.Mock };

  const existingCharge = {
    id: 1,
    chargeId: 3,
    name: 'Seguro de Daños',
    amount: 120.5,
    chargeCalculationType: { id: 1, code: 'chargeCalculationType.flat', value: 'Flat' },
    chargeTimeType: { id: 8, code: 'chargeTimeType.instalmentFee', value: 'Instalment Fee' }
  };

  const catalogCharge = {
    id: 2,
    name: 'Seguro de Vida',
    amount: 242.57,
    chargeCalculationType: { id: 1, code: 'chargeCalculationType.flat', value: 'Flat' },
    chargeTimeType: { id: 8, code: 'chargeTimeType.instalmentFee', value: 'Instalment Fee' },
    chargePaymentMode: { id: 0, value: 'Regular' }
  };

  beforeEach(() => {
    dialogMock = { open: jest.fn() };
    cdrMock = { markForCheck: jest.fn() };

    TestBed.configureTestingModule({
      providers: [
        { provide: MatDialog, useValue: dialogMock },
        { provide: ChangeDetectorRef, useValue: cdrMock },
        { provide: Dates, useValue: { formatDate: jest.fn((d: any) => d) } },
        { provide: SettingsService, useValue: { dateFormat: 'dd MMMM yyyy', maxFutureDate: new Date() } },
        { provide: TranslateService, useValue: { instant: jest.fn((key: string) => key) } },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { params: { loanId: '1' } }
          }
        }
      ]
    });

    component = TestBed.runInInjectionContext(() => new LoansAccountChargesStepComponent());
    component.loansAccountTemplate = { charges: [existingCharge] };
    component.loansAccountProductTemplate = {
      chargeOptions: [catalogCharge],
      loanPurposeOptions: [],
      overdueCharges: []
    };
    component.ngOnInit();
  });

  it('preserves added charges when loansAccountFormValid triggers ngOnChanges in edit mode', () => {
    const selectRef: any = { value: catalogCharge };
    component.addCharge(selectRef);

    expect(component.pristine).toBe(false);
    expect(component.loansAccountCharges.charges).toHaveLength(2);
    expect(cdrMock.markForCheck).toHaveBeenCalled();

    // Simulate parent EditLoansAccountComponent flipping [loansAccountFormValid] from false -> true
    component.loansAccountFormValid = true;
    component.ngOnChanges({
      loansAccountFormValid: new SimpleChange(false, true, false)
    });

    expect(component.loansAccountCharges.charges).toHaveLength(2);
    expect(component.loansAccountCharges.charges.map((c: any) => c.chargeId)).toEqual([
      3,
      2
    ]);
  });

  it('preserves edited charge amount after MatDialog confirmation and marks OnPush dirty', () => {
    dialogMock.open.mockReturnValue({
      afterClosed: () => of({ data: { value: { amount: '150.75' } } })
    });

    const targetCharge = component.chargesDataSource[0];
    component.editChargeAmount(targetCharge);

    expect(component.pristine).toBe(false);
    expect(component.loansAccountCharges.charges[0].amount).toBe(150.75);
    expect(cdrMock.markForCheck).toHaveBeenCalled();

    component.ngOnChanges({
      loansAccountFormValid: new SimpleChange(false, true, false)
    });

    expect(component.loansAccountCharges.charges[0].amount).toBe(150.75);
  });

  it('keeps pristine true and does not alter charges when edit dialog is cancelled', () => {
    dialogMock.open.mockReturnValue({
      afterClosed: () => of(undefined)
    });

    component.editChargeAmount(component.chargesDataSource[0]);

    expect(component.pristine).toBe(true);
    expect(component.loansAccountCharges.charges[0].amount).toBe(120.5);
  });

  it('removes deleted charge and does not restore it on subsequent loansAccountFormValid change', () => {
    dialogMock.open.mockReturnValue({
      afterClosed: () => of({ delete: true })
    });

    component.deleteCharge(component.chargesDataSource[0]);

    expect(component.pristine).toBe(false);
    expect(component.loansAccountCharges.charges).toHaveLength(0);
    expect(cdrMock.markForCheck).toHaveBeenCalled();

    component.ngOnChanges({
      loansAccountFormValid: new SimpleChange(false, true, false)
    });

    expect(component.loansAccountCharges.charges).toHaveLength(0);
  });
});

describe('EditLoansAccountComponent (submits charges from charges step)', () => {
  it('sends charges from loansAccountChargesStep in updateLoansAccount payload', () => {
    const updateLoansAccount = jest.fn().mockReturnValue(of({ resourceId: 1 }));
    const routerNavigate = jest.fn();

    TestBed.configureTestingModule({
      providers: [
        { provide: LoansService, useValue: { updateLoansAccount } },
        { provide: Router, useValue: { navigate: routerNavigate } },
        { provide: Dates, useValue: { formatDate: jest.fn((d: any) => d ?? null) } },
        { provide: SettingsService, useValue: { language: { code: 'es_HN' }, dateFormat: 'dd MMMM yyyy' } },
        { provide: TranslateService, useValue: { instant: jest.fn((key: string) => key) } },
        LoanProductService,
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              params: { loanId: '1' },
              queryParams: { productType: 'loan' },
              queryParamMap: convertToParamMap({ productType: 'loan' })
            },
            data: of({
              loansAccountAndTemplate: { id: 1, clientId: 1, productId: 1 },
              loanProductsBasicDetails: []
            })
          }
        }
      ]
    });

    const editComponent = TestBed.runInInjectionContext(() => new EditLoansAccountComponent());
    editComponent.loansAccountDetailsStep = {
      loansAccountDetailsForm: { valid: true, pristine: true } as any,
      loansAccountDetails: { productId: 1, fundId: 2, submittedOnDate: '06 diciembre 2016' }
    } as any;
    editComponent.loansAccountTermsStep = {
      loansAccountTermsForm: { valid: true, pristine: true } as any,
      pristine: true,
      loansAccountTerms: {
        principalAmount: 454811.11,
        interestRatePerPeriod: 9.5,
        rediscountFundingRate: 8,
        expectedDisbursementDate: '30 mayo 2017'
      },
      loanCollateral: { collateral: [] },
      disbursementData: { disbursementData: [] }
    } as any;
    editComponent.loansAccountChargesStep = {
      pristine: false,
      loansAccountCharges: {
        charges: [
          { id: 1, chargeId: 3, amount: 122.57 },
          { id: 2, chargeId: 2, amount: 242.57 }
        ]
      }
    } as any;

    expect(editComponent.loansAccountFormValidAndNotPristine).toBe(true);

    editComponent.submitLoanProduct();

    expect(updateLoansAccount).toHaveBeenCalledTimes(1);
    const submittedPayload = updateLoansAccount.mock.calls[0][2];
    expect(submittedPayload.charges).toEqual([
      { id: 1, chargeId: 3, amount: 122.57, dueDate: undefined },
      { chargeId: 2, amount: 242.57, dueDate: undefined }
    ]);
    expect(submittedPayload.rediscountFundingRate).toBe(8);
  });
});
