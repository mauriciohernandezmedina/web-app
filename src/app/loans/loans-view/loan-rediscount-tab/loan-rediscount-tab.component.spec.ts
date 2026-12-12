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
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { ActivatedRoute, Router } from '@angular/router';
import { FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { faCheck, faCoins, faMoneyBill, faPercent, faTableCells, faUndo } from '@fortawesome/free-solid-svg-icons';
import { TranslateModule } from '@ngx-translate/core';
import { BehaviorSubject, of } from 'rxjs';
import { AuthenticationService } from 'app/core/authentication/authentication.service';
import { Dates } from 'app/core/utils/dates';
import { LoanRediscountObligationData } from 'app/loans/models/loan-rediscount.model';
import { LoanRediscountService } from 'app/loans/services/loan-rediscount.service';
import { LoanProductService } from 'app/products/loan-products/services/loan-product.service';
import { SettingsService } from 'app/settings/settings.service';
import { environment } from '../../../../environments/environment';
import { RediscountPrepayDialogComponent } from './dialogs/rediscount-prepay-dialog/rediscount-prepay-dialog.component';
import { RediscountRateChangeDialogComponent } from './dialogs/rediscount-rate-change-dialog/rediscount-rate-change-dialog.component';
import { LoanRediscountTabComponent } from './loan-rediscount-tab.component';

function buildObligation(overrides: Partial<LoanRediscountObligationData> = {}): LoanRediscountObligationData {
  return {
    loanId: 77,
    loanAccountNo: '000000077',
    loanProductId: 5,
    loanProductName: 'Credito Redescuento',
    currencyCode: 'COP',
    isRediscounted: true,
    obligationExists: true,
    obligationId: 10,
    fundId: 2,
    fundName: 'Fondo de Aportaciones',
    status: 300,
    statusCode: 'ACTIVE',
    activationMode: 'POST_DISBURSEMENT',
    activatedOnDate: [
      2026,
      12,
      1
    ],
    principalAmount: 1000,
    principalPaid: 200,
    principalOutstanding: 800,
    interestCharged: 70,
    interestPaid: 20,
    interestOutstanding: 50,
    currentFundingRate: 7.0,
    currentClientRate: 9.5,
    currentMargin: 2.5,
    installments: [
      {
        id: 101,
        obligationId: 10,
        installmentNumber: 1,
        fromDate: [
          2026,
          12,
          1
        ],
        dueDate: [
          2027,
          1,
          1
        ],
        principalAmount: 500,
        principalCompleted: 200,
        principalOutstanding: 300,
        interestCharged: 35,
        interestCompleted: 20,
        interestOutstanding: 15,
        totalDue: 535,
        totalOutstanding: 315,
        fundingAnnualRate: 7.0,
        obligationsMet: false
      }
    ],
    transactions: [
      {
        id: 1,
        obligationId: 10,
        transactionType: 1,
        transactionTypeCode: 'ACTIVATION',
        transactionDate: [
          2026,
          12,
          1
        ],
        amount: 1000,
        principalPortion: 0,
        interestPortion: 0,
        outstandingBalance: 1000,
        reversed: false
      },
      {
        id: 2,
        obligationId: 10,
        transactionType: 2,
        transactionTypeCode: 'INSTALLMENT_PAYMENT',
        transactionDate: [
          2026,
          12,
          15
        ],
        amount: 220,
        principalPortion: 200,
        interestPortion: 20,
        outstandingBalance: 800,
        paymentTypeId: 1,
        paymentTypeName: 'Transfer',
        journalTransactionId: 'RD2',
        reversed: false
      }
    ],
    rateHistory: [
      {
        id: 1,
        loanId: 77,
        effectiveFromDate: [
          2026,
          12,
          1
        ],
        fundingAnnualRate: 7.0,
        clientAnnualRate: 9.5,
        margin: 2.5,
        passToClient: false,
        createdOnUtc: '2026-12-01T10:00:00Z'
      }
    ],
    paymentTypeOptions: [{ id: 1, name: 'Transfer' }],
    ...overrides
  };
}

describe('LoanRediscountTabComponent & Dialogs (Phase 2)', () => {
  const originalRbac = environment.productionModeEnableRBAC;

  afterEach(() => {
    environment.productionModeEnableRBAC = originalRbac;
    localStorage.removeItem('mifosXLanguage');
    TestBed.resetTestingModule();
  });

  describe('LoanRediscountTabComponent', () => {
    let routeData$: BehaviorSubject<{ loanRediscountData: LoanRediscountObligationData }>;
    let rediscountServiceMock: {
      getLoanRediscount: jest.Mock;
      executeLoanRediscountCommand: jest.Mock;
      undoRediscountTransaction: jest.Mock;
    };
    let dialogMock: { open: jest.Mock };
    let routerMock: { url: string; navigateByUrl: jest.Mock; navigate: jest.Mock };
    let loanProductServiceMock: { productType: { value: string } };

    function renderTab(
      initialData: LoanRediscountObligationData,
      permissions: string[] = ['ALL_FUNCTIONS'],
      rbacEnabled = true
    ): ComponentFixture<LoanRediscountTabComponent> {
      environment.productionModeEnableRBAC = rbacEnabled;
      localStorage.setItem('mifosXLanguage', JSON.stringify({ name: 'en-US', code: 'en' }));
      routeData$ = new BehaviorSubject({ loanRediscountData: initialData });
      rediscountServiceMock = {
        getLoanRediscount: jest.fn().mockReturnValue(of(initialData)),
        executeLoanRediscountCommand: jest.fn().mockReturnValue(of({ resourceId: 77 })),
        undoRediscountTransaction: jest.fn().mockReturnValue(of({ resourceId: 77 }))
      };
      dialogMock = {
        open: jest.fn().mockReturnValue({ afterClosed: () => of(null) })
      };
      routerMock = {
        url: '/clients/1/loans-accounts/77/rediscount?productType=loan',
        navigateByUrl: jest.fn().mockResolvedValue(true),
        navigate: jest.fn().mockResolvedValue(true)
      };
      loanProductServiceMock = {
        productType: { value: 'loan' }
      };

      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        imports: [
          LoanRediscountTabComponent,
          NoopAnimationsModule,
          TranslateModule.forRoot()
        ],
        providers: [
          provideNativeDateAdapter(),
          DatePipe,
          DecimalPipe,
          {
            provide: Dates,
            useValue: {
              formatDate: () => '20 December 2026',
              angularToMomentFormat: () => 'DD MMMM YYYY',
              getMomentLocale: () => 'en'
            }
          },
          {
            provide: ActivatedRoute,
            useValue: {
              data: routeData$,
              snapshot: {
                paramMap: { get: (k: string) => (k === 'loanId' ? '77' : null) }
              },
              parent: {
                snapshot: {
                  paramMap: { get: (k: string) => (k === 'loanId' ? '77' : null) }
                }
              }
            }
          },
          { provide: LoanRediscountService, useValue: rediscountServiceMock },
          { provide: MatDialog, useValue: dialogMock },
          { provide: Router, useValue: routerMock },
          { provide: LoanProductService, useValue: loanProductServiceMock },
          {
            provide: SettingsService,
            useValue: {
              businessDate: new Date(2026, 11, 7),
              maxFutureDate: new Date(2030, 0, 1),
              dateFormat: 'dd MMMM yyyy',
              datetimeFormat: 'dd MMMM yyyy HH:mm',
              decimals: '2',
              language: { code: 'en' }
            }
          },
          {
            provide: AuthenticationService,
            useValue: { getCredentials: () => ({ permissions }) }
          }
        ]
      });

      const faLibrary = TestBed.inject(FaIconLibrary);
      faLibrary.addIcons(faCheck, faMoneyBill, faCoins, faPercent, faTableCells, faUndo);

      const fixture = TestBed.createComponent(LoanRediscountTabComponent);
      fixture.detectChanges();
      return fixture;
    }

    it('does not render Activate or individual Pay buttons and displays the treasury informational note', () => {
      const fixture = renderTab(buildObligation({ status: 300, statusCode: 'ACTIVE' }));
      const el: HTMLElement = fixture.nativeElement;

      expect(el.querySelector('[data-testid="btn-activate-rediscount"]')).toBeNull();
      expect(el.querySelector('[data-testid="btn-pay-rediscount"]')).toBeNull();
      expect(el.querySelector('[data-testid="btn-pay-installment-101"]')).toBeNull();
      expect(el.querySelector('[data-testid="rediscount-treasury-note"]')).not.toBeNull();
      expect(fixture.componentInstance.scheduleColumns).not.toContain('actions');
    });

    it('shows Prepay and Change Rate in status 300 (ACTIVE) with permissions and keeps LIFO Undo on transactions', () => {
      const fixture = renderTab(buildObligation({ status: 300, statusCode: 'ACTIVE' }));
      const el: HTMLElement = fixture.nativeElement;

      expect(el.querySelector('[data-testid="btn-prepay-rediscount"]')).not.toBeNull();
      expect(el.querySelector('[data-testid="btn-change-rate-rediscount"]')).not.toBeNull();
      expect(el.querySelector('[data-testid="btn-undo-tx-2"]')).not.toBeNull();
      expect(el.querySelector('[data-testid="btn-undo-tx-1"]')).toBeNull(); // LIFO: only latest active tx #2
    });

    it('never allows undoing activation transactions (transactionType === 1)', () => {
      const fixture = renderTab(
        buildObligation({
          status: 300,
          statusCode: 'ACTIVE',
          transactions: [
            {
              id: 1,
              obligationId: 10,
              transactionType: 1,
              transactionTypeCode: 'ACTIVATION',
              transactionDate: [
                2026,
                12,
                1
              ],
              amount: 1000,
              principalPortion: 0,
              interestPortion: 0,
              outstandingBalance: 1000,
              reversed: false
            }
          ]
        })
      );
      const el: HTMLElement = fixture.nativeElement;

      expect(el.querySelector('[data-testid="btn-undo-tx-1"]')).toBeNull();
    });

    it('hides all exceptional action buttons in status 600 (CLOSED)', () => {
      const fixture = renderTab(
        buildObligation({
          status: 600,
          statusCode: 'CLOSED',
          principalOutstanding: 0,
          interestOutstanding: 0
        })
      );
      const el: HTMLElement = fixture.nativeElement;

      expect(el.querySelector('[data-testid="btn-activate-rediscount"]')).toBeNull();
      expect(el.querySelector('[data-testid="btn-pay-rediscount"]')).toBeNull();
      expect(el.querySelector('[data-testid="btn-prepay-rediscount"]')).toBeNull();
      expect(el.querySelector('[data-testid="btn-change-rate-rediscount"]')).toBeNull();
    });

    it('enforces granular permissions via *mifosxHasPermission', () => {
      const fixture = renderTab(buildObligation({ status: 300 }), [
        'READ_LOANREDISCOUNT',
        'CHANGERATE_LOANREDISCOUNT'
      ]);
      const el: HTMLElement = fixture.nativeElement;

      expect(el.querySelector('[data-testid="btn-prepay-rediscount"]')).toBeNull();
      expect(el.querySelector('[data-testid="btn-change-rate-rediscount"]')).not.toBeNull();
      expect(el.querySelector('[data-testid="btn-undo-tx-2"]')).toBeNull();
      expect(el.querySelector('[data-testid="btn-journal-tx-2"]')).toBeNull();
    });

    it('renders View Journal Entries button only when journalTransactionId is present and navigates on click', () => {
      const fixture = renderTab(buildObligation({ status: 300, statusCode: 'ACTIVE' }), [
        'READ_LOANREDISCOUNT',
        'READ_JOURNALENTRY'
      ]);
      const el: HTMLElement = fixture.nativeElement;

      expect(el.querySelector('[data-testid="btn-journal-tx-1"]')).toBeNull();
      const journalBtn = el.querySelector('[data-testid="btn-journal-tx-2"]') as HTMLButtonElement | null;
      expect(journalBtn).not.toBeNull();

      journalBtn?.click();

      expect(routerMock.navigate).toHaveBeenCalledWith([
        '/',
        'accounting',
        'journal-entries',
        'transactions',
        'view',
        'RD2'
      ]);
    });

    it('renders all three mat-tables with .flex-100 and zero .flex-fill in DOM', () => {
      const fixture = renderTab(buildObligation({ status: 300 }));
      const el: HTMLElement = fixture.nativeElement;

      const tables = Array.from(el.querySelectorAll('table[mat-table]'));
      expect(tables.length).toBe(3);
      expect(tables.map((t) => t.getAttribute('data-testid'))).toEqual([
        'fund-transactions-table',
        'rate-history-table',
        'mirror-schedule-table'
      ]);
      for (const table of tables) {
        expect(table.classList.contains('flex-100')).toBe(true);
        expect(table.classList.contains('flex-fill')).toBe(false);
        expect(table.parentElement?.classList.contains('flex-fill')).toBe(false);
      }
      expect(el.querySelectorAll('.flex-fill').length).toBe(0);
    });

    it('paginates mirror schedule (12 rows per page), fund transactions, and rate history tables', () => {
      const manyInstallments = Array.from({ length: 25 }, (_, idx) => ({
        id: 200 + idx,
        obligationId: 10,
        installmentNumber: idx + 1,
        fromDate: [
          2026,
          12,
          1
        ],
        dueDate: [
          2027,
          1,
          1
        ],
        principalAmount: 100,
        principalCompleted: 0,
        principalOutstanding: 100,
        interestCharged: 10,
        interestCompleted: 0,
        interestOutstanding: 10,
        totalDue: 110,
        totalOutstanding: 110,
        fundingAnnualRate: 7.0,
        obligationsMet: false
      }));

      const fixture = renderTab(buildObligation({ status: 300, installments: manyInstallments }));
      const el: HTMLElement = fixture.nativeElement;

      expect(el.querySelector('[data-testid="fund-transactions-paginator"]')).not.toBeNull();
      expect(el.querySelector('[data-testid="rate-history-paginator"]')).not.toBeNull();
      expect(el.querySelector('[data-testid="mirror-schedule-paginator"]')).not.toBeNull();

      const visibleScheduleRows = el.querySelectorAll('[data-testid="mirror-schedule-table"] tbody tr');
      expect(visibleScheduleRows.length).toBe(12);
    });

    it('updates rendered tables via OnPush immutable reload after executing command from dialog', () => {
      const initial = buildObligation({ status: 300 });
      const updated = buildObligation({
        status: 300,
        currentFundingRate: 6.5,
        currentClientRate: 9.5,
        currentMargin: 3.0,
        rateHistory: [
          ...initial.rateHistory,
          {
            id: 2,
            loanId: 77,
            effectiveFromDate: [
              2026,
              12,
              20
            ],
            fundingAnnualRate: 6.5,
            clientAnnualRate: 9.5,
            margin: 3.0,
            passToClient: false,
            createdOnUtc: '2026-12-20T12:00:00Z'
          }
        ]
      });

      const fixture = renderTab(initial);
      rediscountServiceMock.getLoanRediscount.mockReturnValue(of(updated));
      dialogMock.open.mockReturnValue({
        afterClosed: () =>
          of({
            confirm: true,
            effectiveFromDate: new Date(2026, 11, 20),
            newFundingAnnualRate: 6.5,
            passToClient: false
          })
      });

      const rateRowsBefore = fixture.nativeElement.querySelectorAll('[data-testid="rate-history-table"] tbody tr');
      expect(rateRowsBefore.length).toBe(1);

      fixture.componentInstance.openChangeRateDialog();
      fixture.detectChanges();

      expect(dialogMock.open).toHaveBeenCalledTimes(1);
      expect(rediscountServiceMock.executeLoanRediscountCommand).toHaveBeenCalledWith(
        '77',
        'changeRate',
        expect.objectContaining({
          newFundingAnnualRate: 6.5,
          passToClient: false,
          dateFormat: 'dd MMMM yyyy',
          locale: 'en'
        })
      );
      const rateRowsAfter = fixture.nativeElement.querySelectorAll('[data-testid="rate-history-table"] tbody tr');
      expect(rateRowsAfter.length).toBe(2);
      expect(fixture.componentInstance.rateHistory).not.toBe(updated.rateHistory);
      expect(routerMock.navigateByUrl).not.toHaveBeenCalled();
    });

    it('reloads parent loan route when changeRate passes rate change to client', async () => {
      const initial = buildObligation({ status: 300 });
      const fixture = renderTab(initial);
      dialogMock.open.mockReturnValue({
        afterClosed: () =>
          of({
            confirm: true,
            effectiveFromDate: new Date(2026, 11, 20),
            newFundingAnnualRate: 7.0,
            passToClient: true
          })
      });

      fixture.componentInstance.openChangeRateDialog();
      await fixture.whenStable();

      expect(rediscountServiceMock.executeLoanRediscountCommand).toHaveBeenCalledWith(
        '77',
        'changeRate',
        expect.objectContaining({
          newFundingAnnualRate: 7.0,
          passToClient: true
        })
      );
      expect(routerMock.navigateByUrl).toHaveBeenCalledWith('/clients', { skipLocationChange: true });
      expect(routerMock.navigate).toHaveBeenCalledWith(['/clients/1/loans-accounts/77/rediscount'], {
        queryParams: { productType: 'loan' }
      });
    });

    it('dispatches changeClientRate and reloads parent loan route when dialog returns CLIENT_RATE mode', async () => {
      const initial = buildObligation({ status: 300 });
      const fixture = renderTab(initial);
      dialogMock.open.mockReturnValue({
        afterClosed: () =>
          of({
            confirm: true,
            mode: 'CLIENT_RATE',
            payload: {
              effectiveFromDate: new Date(2026, 11, 20),
              newClientAnnualRate: 12.0
            },
            effectiveFromDate: new Date(2026, 11, 20),
            newClientAnnualRate: 12.0
          })
      });

      fixture.componentInstance.openChangeRateDialog();
      await fixture.whenStable();

      expect(rediscountServiceMock.executeLoanRediscountCommand).toHaveBeenCalledWith(
        '77',
        'changeClientRate',
        expect.objectContaining({
          effectiveFromDate: '20 December 2026',
          newClientAnnualRate: 12.0,
          dateFormat: 'dd MMMM yyyy',
          locale: 'en'
        })
      );
      expect(routerMock.navigateByUrl).toHaveBeenCalledWith('/clients', { skipLocationChange: true });
      expect(routerMock.navigate).toHaveBeenCalledWith(['/clients/1/loans-accounts/77/rediscount'], {
        queryParams: { productType: 'loan' }
      });
    });
  });

  describe('RediscountRateChangeDialogComponent', () => {
    let dialogRefCloseSpy: jest.Mock;

    function createRateDialog(
      data = { currentFundingRate: 7.0, currentClientRate: 9.5, currentMargin: 2.5 }
    ): RediscountRateChangeDialogComponent {
      dialogRefCloseSpy = jest.fn();
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        imports: [
          RediscountRateChangeDialogComponent,
          NoopAnimationsModule,
          TranslateModule.forRoot()
        ],
        providers: [
          provideNativeDateAdapter(),
          { provide: MatDialogRef, useValue: { close: dialogRefCloseSpy } },
          { provide: MAT_DIALOG_DATA, useValue: data },
          {
            provide: SettingsService,
            useValue: {
              businessDate: new Date(2026, 11, 7),
              maxFutureDate: new Date(2030, 0, 1)
            }
          }
        ]
      });

      const fixture = TestBed.createComponent(RediscountRateChangeDialogComponent);
      fixture.detectChanges();
      return fixture.componentInstance;
    }

    it('rejects newFundingAnnualRate <= 0 and rejects > currentClientRate when passToClient is false', () => {
      const dialog = createRateDialog();

      dialog.rateChangeForm.patchValue({ newFundingAnnualRate: 0, passToClient: false });
      expect(dialog.rateChangeForm.controls.newFundingAnnualRate.hasError('min')).toBe(true);
      expect(dialog.rateChangeForm.invalid).toBe(true);

      dialog.rateChangeForm.patchValue({ newFundingAnnualRate: 10.0, passToClient: false });
      expect(dialog.rateChangeForm.controls.newFundingAnnualRate.hasError('exceedsClientRate')).toBe(true);
      expect(dialog.rateChangeForm.invalid).toBe(true);

      dialog.rateChangeForm.patchValue({ newFundingAnnualRate: 6.0, passToClient: false });
      expect(dialog.rateChangeForm.valid).toBe(true);
      expect(dialog.projectedClientRate).toBe(9.5);
      expect(dialog.projectedMargin).toBe(3.5);
    });

    it('computes projected client rate and preserves margin when passToClient is true', () => {
      const dialog = createRateDialog();

      dialog.rateChangeForm.patchValue({ newFundingAnnualRate: 10.0, passToClient: true });
      expect(dialog.rateChangeForm.controls.newFundingAnnualRate.hasError('exceedsClientRate')).toBe(false);
      expect(dialog.rateChangeForm.valid).toBe(true);
      expect(dialog.projectedClientRate).toBe(12.5);
      expect(dialog.projectedMargin).toBe(2.5);

      dialog.confirm();
      expect(dialogRefCloseSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          confirm: true,
          mode: 'FUNDING_RATE',
          payload: expect.objectContaining({
            newFundingAnnualRate: 10.0,
            passToClient: true
          })
        })
      );
    });

    it('synchronizes newClientAnnualRate and newIntermediationMargin bidirectionally without loops in CLIENT_RATE mode', () => {
      const dialog = createRateDialog({ currentFundingRate: 7.0, currentClientRate: 9.5, currentMargin: 2.5 });

      dialog.rateChangeForm.controls.mode.setValue('CLIENT_RATE');
      expect(dialog.isClientRateMode).toBe(true);
      // Unchanged rate is initially invalid
      expect(dialog.rateChangeForm.controls.newClientAnnualRate.hasError('clientRateUnchanged')).toBe(true);
      expect(dialog.rateChangeForm.invalid).toBe(true);

      // Editing client rate updates margin
      dialog.rateChangeForm.controls.newClientAnnualRate.setValue(12.0);
      expect(dialog.rateChangeForm.controls.newIntermediationMargin.value).toBe(5);
      expect(dialog.projectedFundingRate).toBe(7.0);
      expect(dialog.projectedClientRate).toBe(12.0);
      expect(dialog.projectedMargin).toBe(5.0);
      expect(dialog.rateChangeForm.valid).toBe(true);

      // Editing margin updates client rate
      dialog.rateChangeForm.controls.newIntermediationMargin.setValue(4.25);
      expect(dialog.rateChangeForm.controls.newClientAnnualRate.value).toBe(11.25);
      expect(dialog.projectedClientRate).toBe(11.25);
      expect(dialog.projectedMargin).toBe(4.25);
      expect(dialog.rateChangeForm.valid).toBe(true);

      // Boundary 0% margin is valid (client rate == funding rate)
      dialog.rateChangeForm.controls.newIntermediationMargin.setValue(0);
      expect(dialog.rateChangeForm.controls.newClientAnnualRate.value).toBe(7);
      expect(dialog.rateChangeForm.controls.newClientAnnualRate.hasError('belowFundingRate')).toBe(false);
      expect(dialog.rateChangeForm.controls.newIntermediationMargin.hasError('min')).toBe(false);
      expect(dialog.rateChangeForm.valid).toBe(true);

      // Negative margin is rejected
      dialog.rateChangeForm.controls.newIntermediationMargin.setValue(-0.5);
      expect(dialog.rateChangeForm.controls.newIntermediationMargin.hasError('min')).toBe(true);
      expect(dialog.rateChangeForm.controls.newClientAnnualRate.value).toBe(6.5);
      expect(dialog.rateChangeForm.controls.newClientAnnualRate.hasError('belowFundingRate')).toBe(true);
      expect(dialog.rateChangeForm.invalid).toBe(true);

      // Client rate below funding rate is rejected
      dialog.rateChangeForm.controls.newClientAnnualRate.setValue(6.0);
      expect(dialog.rateChangeForm.controls.newClientAnnualRate.hasError('belowFundingRate')).toBe(true);
      expect(dialog.rateChangeForm.controls.newIntermediationMargin.value).toBe(-1);
      expect(dialog.rateChangeForm.invalid).toBe(true);

      // Valid submission returns { mode: 'CLIENT_RATE', payload }
      dialog.rateChangeForm.controls.newClientAnnualRate.setValue(12.0);
      expect(dialog.rateChangeForm.valid).toBe(true);
      dialog.confirm();
      expect(dialogRefCloseSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          confirm: true,
          mode: 'CLIENT_RATE',
          payload: expect.objectContaining({
            newClientAnnualRate: 12.0
          })
        })
      );
    });
  });

  describe('RediscountPrepayDialogComponent', () => {
    function createPrepayDialog(): RediscountPrepayDialogComponent {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        imports: [
          RediscountPrepayDialogComponent,
          NoopAnimationsModule,
          TranslateModule.forRoot()
        ],
        providers: [
          provideNativeDateAdapter(),
          { provide: MatDialogRef, useValue: { close: jest.fn() } },
          {
            provide: MAT_DIALOG_DATA,
            useValue: {
              currencyCode: 'COP',
              principalOutstanding: 1000,
              interestOutstanding: 50,
              paymentTypeOptions: [{ id: 1, name: 'Cash' }]
            }
          },
          {
            provide: SettingsService,
            useValue: {
              businessDate: new Date(2026, 11, 7),
              maxFutureDate: new Date(2030, 0, 1)
            }
          }
        ]
      });

      const fixture = TestBed.createComponent(RediscountPrepayDialogComponent);
      fixture.detectChanges();
      return fixture.componentInstance;
    }

    it('defaults recalculationStrategy to REDUCE_INSTALLMENT and requires positive principalAmount within outstanding', () => {
      const dialog = createPrepayDialog();

      expect(dialog.prepayForm.controls.recalculationStrategy.value).toBe('REDUCE_INSTALLMENT');
      expect(dialog.prepayForm.controls.principalAmount.hasError('required')).toBe(true);
      expect(dialog.prepayForm.invalid).toBe(true);

      dialog.prepayForm.patchValue({ principalAmount: 0 });
      expect(dialog.prepayForm.controls.principalAmount.hasError('positive')).toBe(true);

      dialog.prepayForm.patchValue({ principalAmount: 1500 });
      expect(dialog.prepayForm.controls.principalAmount.hasError('max')).toBe(true);

      dialog.prepayForm.patchValue({ principalAmount: 250, recalculationStrategy: null });
      expect(dialog.prepayForm.controls.recalculationStrategy.hasError('required')).toBe(true);

      dialog.prepayForm.patchValue({ principalAmount: 250, recalculationStrategy: 'REDUCE_TERM' });
      expect(dialog.prepayForm.valid).toBe(true);
    });
  });
});
