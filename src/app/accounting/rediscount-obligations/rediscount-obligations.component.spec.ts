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
import { MatDialog } from '@angular/material/dialog';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { ActivatedRoute } from '@angular/router';
import { FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { faFileExport, faFilePdf, faMoneyBill, faPercent, faSearch } from '@fortawesome/free-solid-svg-icons';
import { TranslateModule } from '@ngx-translate/core';
import { of } from 'rxjs';
import { AlertService } from 'app/core/alert/alert.service';
import { AuthenticationService } from 'app/core/authentication/authentication.service';
import { Dates } from 'app/core/utils/dates';
import { RediscountDueInstallmentItem, RediscountRateChangePreviewItem } from 'app/loans/models/loan-rediscount.model';
import { LoanRediscountService } from 'app/loans/services/loan-rediscount.service';
import { SettingsService } from 'app/settings/settings.service';
import { SystemService } from 'app/system/system.service';
import { environment } from '../../../environments/environment';
import { RediscountObligationsComponent } from './rediscount-obligations.component';

const mockPdfSave = jest.fn();
const mockPdfSetFontSize = jest.fn();
const mockPdfText = jest.fn();

jest.mock('jspdf', () => ({
  jsPDF: jest.fn().mockImplementation(() => ({
    setFontSize: mockPdfSetFontSize,
    text: mockPdfText,
    save: mockPdfSave
  }))
}));

const mockAutoTable = jest.fn();
jest.mock('jspdf-autotable', () => ({
  __esModule: true,
  default: (...args: any[]) => mockAutoTable(...args)
}));

function buildDueItem(overrides: Partial<RediscountDueInstallmentItem> = {}): RediscountDueInstallmentItem {
  return {
    installmentId: 101,
    obligationId: 10,
    loanId: 77,
    loanAccountNo: '000000077',
    productId: 5,
    productName: 'Credito Redescuento',
    fundId: 2,
    fundName: 'Fondo de Aportaciones',
    clientId: 9,
    clientName: 'Ana Perez',
    currencyCode: 'COP',
    installmentNumber: 1,
    fromDate: [
      2026,
      11,
      1
    ],
    dueDate: [
      2026,
      12,
      1
    ],
    principalAmount: 1000.01,
    principalCompleted: 0,
    principalOutstanding: 1000.01,
    interestCharged: 333.33,
    interestCompleted: 0,
    interestOutstanding: 333.33,
    totalOutstanding: 1333.34,
    fundingAnnualRate: 7.0,
    overdue: false,
    ...overrides
  };
}

function buildRatePreviewItem(
  overrides: Partial<RediscountRateChangePreviewItem> = {}
): RediscountRateChangePreviewItem {
  return {
    obligationId: 10,
    loanId: 77,
    loanAccountNo: '000000077',
    productId: 5,
    productName: 'Credito Redescuento',
    fundId: 2,
    fundName: 'Fondo de Aportaciones',
    clientName: 'Ana Perez',
    currentFundingRate: 7.0,
    currentClientRate: 9.5,
    projectedFundingRate: 6.0,
    projectedClientRate: 9.5,
    passToClient: false,
    effectiveFromInstallmentNumber: 2,
    effectiveFromDate: [
      2027,
      1,
      1
    ],
    affectedInstallmentsCount: 10,
    eligible: true,
    ineligibleReason: null,
    ...overrides
  };
}

describe('RediscountObligationsComponent (Phase 3)', () => {
  const originalRbac = environment.productionModeEnableRBAC;
  let component: RediscountObligationsComponent;
  let fixture: ComponentFixture<RediscountObligationsComponent>;
  let rediscountServiceMock: {
    getDueInstallments: jest.Mock;
    batchPayInstallments: jest.Mock;
    previewBatchRateChange: jest.Mock;
    applyBatchRateChange: jest.Mock;
    previewBatchClientRateChange: jest.Mock;
    applyBatchClientRateChange: jest.Mock;
  };
  let systemServiceMock: {
    getCodes: jest.Mock;
    getCodeValues: jest.Mock;
  };
  let dialogMock: { open: jest.Mock };
  let alertServiceMock: { alert: jest.Mock };

  beforeEach(() => {
    environment.productionModeEnableRBAC = true;
    localStorage.setItem('mifosXLanguage', JSON.stringify({ name: 'en-US', code: 'en' }));

    mockPdfSave.mockClear();
    mockPdfSetFontSize.mockClear();
    mockPdfText.mockClear();
    mockAutoTable.mockClear();

    rediscountServiceMock = {
      getDueInstallments: jest.fn().mockReturnValue(of([])),
      batchPayInstallments: jest.fn().mockReturnValue(
        of({
          batchReference: 'BATCH-001',
          installmentsCount: 2,
          totalAmountPaid: 1333.34
        })
      ),
      previewBatchRateChange: jest.fn().mockReturnValue(of([])),
      applyBatchRateChange: jest.fn().mockReturnValue(
        of({
          updatedCount: 1,
          skippedCount: 0
        })
      ),
      previewBatchClientRateChange: jest.fn().mockReturnValue(of([])),
      applyBatchClientRateChange: jest.fn().mockReturnValue(
        of({
          updatedCount: 1,
          skippedCount: 0,
          updatedLoanIds: [77]
        })
      )
    };

    systemServiceMock = {
      getCodes: jest.fn().mockReturnValue(
        of([
          { id: 16, name: 'ClientType' },
          { id: 17, name: 'Gender' }
        ])
      ),
      getCodeValues: jest.fn().mockReturnValue(
        of([
          { id: 101, name: 'Empleado', active: true },
          { id: 102, name: 'Ex-Empleado', active: true },
          { id: 103, name: 'Inactivo', active: false }
        ])
      )
    };

    dialogMock = {
      open: jest.fn().mockReturnValue({ afterClosed: () => of(null) })
    };

    alertServiceMock = {
      alert: jest.fn()
    };

    TestBed.configureTestingModule({
      imports: [
        RediscountObligationsComponent,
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
            formatDate: jest.fn((date: any) => {
              if (!date) return '';
              const d = date instanceof Date ? date : new Date(date);
              const y = d.getFullYear();
              const m = String(d.getMonth() + 1).padStart(2, '0');
              const day = String(d.getDate()).padStart(2, '0');
              return `${y}-${m}-${day}`;
            }),
            angularToMomentFormat: () => 'YYYY-MM-DD',
            getMomentLocale: () => 'en'
          }
        },
        {
          provide: ActivatedRoute,
          useValue: {
            data: of({
              funds: [{ id: 2, name: 'Fondo de Aportaciones' }],
              loanProducts: [{ id: 5, name: 'Credito Redescuento' }],
              paymentTypes: [{ id: 1, name: 'Transfer' }]
            })
          }
        },
        { provide: LoanRediscountService, useValue: rediscountServiceMock },
        { provide: SystemService, useValue: systemServiceMock },
        { provide: MatDialog, useValue: dialogMock },
        { provide: AlertService, useValue: alertServiceMock },
        {
          provide: SettingsService,
          useValue: {
            businessDate: new Date(2026, 11, 7),
            maxFutureDate: new Date(2030, 0, 1),
            dateFormat: 'yyyy-MM-dd',
            decimals: '2',
            language: { code: 'en' },
            tenantIdentifier: 'fundevi_fac'
          }
        },
        {
          provide: AuthenticationService,
          useValue: {
            getCredentials: () => ({
              permissions: [
                'READ_LOANREDISCOUNT',
                'PAY_LOANREDISCOUNT',
                'CHANGERATE_LOANREDISCOUNT'
              ]
            })
          }
        }
      ]
    });

    const faLibrary = TestBed.inject(FaIconLibrary);
    faLibrary.addIcons(faSearch, faFileExport, faFilePdf, faMoneyBill, faPercent);

    fixture = TestBed.createComponent(RediscountObligationsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    environment.productionModeEnableRBAC = originalRbac;
    localStorage.removeItem('mifosXLanguage');
    TestBed.resetTestingModule();
  });

  it('computes cent-exact totals in SelectionModel with decimal amounts and masterToggle', () => {
    const item1 = buildDueItem({
      installmentId: 101,
      principalOutstanding: 1000.01,
      interestOutstanding: 333.33,
      totalOutstanding: 1333.34
    });
    const item2 = buildDueItem({
      installmentId: 102,
      loanId: 78,
      loanAccountNo: '000000078',
      principalOutstanding: 333.33,
      interestOutstanding: 1000.01,
      totalOutstanding: 1333.34
    });
    const item3 = buildDueItem({
      installmentId: 103,
      loanId: 79,
      loanAccountNo: '000000079',
      principalOutstanding: 0.1,
      interestOutstanding: 0.2,
      totalOutstanding: 0.3
    });

    rediscountServiceMock.getDueInstallments.mockReturnValue(
      of([
        item1,
        item2,
        item3
      ])
    );
    component.loadDueInstallments();
    fixture.detectChanges();

    expect(component.selectedCount).toBe(0);
    expect(component.selectedTotal).toBe(0);

    // Toggle individual rows (1000.01 + 333.33 + 0.10 = 1333.44 exact without float drift)
    component.toggleRow(item1);
    component.toggleRow(item2);
    expect(component.selectedCount).toBe(2);
    expect(component.selectedPrincipal).toBe(1333.34);
    expect(component.selectedInterest).toBe(1333.34);
    expect(component.selectedTotal).toBe(2666.68);
    expect(component.isAllSelected()).toBe(false);

    // Master toggle selects all remaining
    component.masterToggle();
    expect(component.isAllSelected()).toBe(true);
    expect(component.selectedCount).toBe(3);
    expect(component.selectedPrincipal).toBe(1333.44);
    expect(component.selectedInterest).toBe(1333.54);
    expect(component.selectedTotal).toBe(2666.98);

    // Master toggle again clears selection
    component.masterToggle();
    expect(component.isAllSelected()).toBe(false);
    expect(component.selectedCount).toBe(0);
    expect(component.selectedTotal).toBe(0);
  });

  it('handles empty list safely in exportCsv() and exportPdf()', () => {
    component.dueInstallments = [];
    component.selection.clear();

    const downloadSpy = jest.spyOn(component as any, 'downloadBlob');

    expect(() => component.exportCsv()).not.toThrow();
    expect(() => component.exportPdf()).not.toThrow();
    expect(downloadSpy).not.toHaveBeenCalled();
    expect(mockAutoTable).not.toHaveBeenCalled();
    expect(mockPdfSave).not.toHaveBeenCalled();
  });

  it('exports UTF-8 BOM CSV with totals row and PDF via jsPDF/autoTable when rows exist', () => {
    const item1 = buildDueItem({
      installmentId: 201,
      principalOutstanding: 1000.01,
      interestOutstanding: 333.33,
      totalOutstanding: 1333.34
    });
    const item2 = buildDueItem({
      installmentId: 202,
      principalOutstanding: 200.02,
      interestOutstanding: 50.05,
      totalOutstanding: 250.07
    });

    component.dueInstallments = [
      item1,
      item2
    ];
    component.toggleRow(item1);

    const downloadSpy = jest.spyOn(component as any, 'downloadBlob').mockImplementation(() => {});

    // Export only selected row (item1)
    component.exportCsv();
    expect(downloadSpy).toHaveBeenCalledTimes(1);
    const [
      blob,
      filename
    ] = downloadSpy.mock.calls[0] as [
      Blob,
      string
    ];
    expect(filename).toMatch(/^rediscount-obligations-\d{4}-\d{2}-\d{2}\.csv$/);
    expect(blob).toBeInstanceOf(Blob);

    component.exportPdf();
    expect(mockPdfSetFontSize).toHaveBeenCalled();
    expect(mockPdfText).toHaveBeenCalled();
    expect(mockAutoTable).toHaveBeenCalledTimes(1);
    const autoTableArg = mockAutoTable.mock.calls[0][1];
    expect(autoTableArg.body.length).toBe(1);
    expect(autoTableArg.foot[0]).toContain('1000.01');
    expect(autoTableArg.foot[0]).toContain('333.33');
    expect(autoTableArg.foot[0]).toContain('1333.34');
    expect(mockPdfSave).toHaveBeenCalledTimes(1);
  });

  it('passes dateFormat and locale to getDueInstallments when dates are provided', () => {
    component.filterForm.patchValue({
      fundId: 2,
      productId: 5,
      fromDate: new Date(2026, 11, 1),
      toDate: new Date(2026, 11, 31),
      includeOverdue: true
    });

    component.loadDueInstallments();

    expect(rediscountServiceMock.getDueInstallments).toHaveBeenLastCalledWith({
      fundId: 2,
      productId: 5,
      fromDate: '2026-12-01',
      toDate: '2026-12-31',
      includeOverdue: true,
      dateFormat: 'yyyy-MM-dd',
      locale: 'en'
    });
  });

  it('sends exact installmentIds in batchPayInstallments and triggers immutable reload', () => {
    const item1 = buildDueItem({ installmentId: 301 });
    const item2 = buildDueItem({ installmentId: 302 });
    const remaining = buildDueItem({ installmentId: 303 });

    component.dueInstallments = [
      item1,
      item2
    ];
    component.toggleRow(item1);
    component.toggleRow(item2);

    const previousRef = component.dueInstallments;
    rediscountServiceMock.getDueInstallments.mockReturnValue(of([remaining]));

    dialogMock.open.mockReturnValue({
      afterClosed: () =>
        of({
          data: {
            value: {
              transactionDate: new Date(2026, 11, 10),
              paymentTypeId: 1,
              referenceNumber: 'REM-2026-12',
              note: 'Cutoff batch'
            }
          }
        })
    });

    component.openBatchPayDialog();

    expect(rediscountServiceMock.batchPayInstallments).toHaveBeenCalledWith({
      installmentIds: [
        301,
        302
      ],
      transactionDate: '2026-12-10',
      paymentTypeId: 1,
      referenceNumber: 'REM-2026-12',
      note: 'Cutoff batch',
      dateFormat: 'yyyy-MM-dd',
      locale: 'en'
    });
    expect(alertServiceMock.alert).toHaveBeenCalled();
    expect(component.dueInstallments).not.toBe(previousRef);
    expect(component.dueInstallments).toEqual([remaining]);
    expect(component.selectedCount).toBe(0);
  });

  it('previews and applies batch rate change for both passToClient=false and passToClient=true', () => {
    const eligibleItem = buildRatePreviewItem({
      loanId: 77,
      currentFundingRate: 7.0,
      currentClientRate: 9.5,
      projectedFundingRate: 6.0,
      projectedClientRate: 9.5,
      passToClient: false,
      eligible: true
    });
    const ineligibleItem = buildRatePreviewItem({
      loanId: 88,
      loanAccountNo: '000000088',
      eligible: false,
      ineligibleReason: 'Margin would become negative'
    });

    rediscountServiceMock.previewBatchRateChange.mockReturnValue(
      of([
        eligibleItem,
        ineligibleItem
      ])
    );

    component.rateChangeForm.patchValue({
      fundId: 2,
      productId: 5,
      effectiveFromDate: new Date(2027, 0, 1),
      newFundingAnnualRate: 6.0,
      passToClient: false
    });

    component.previewRateChange();

    expect(rediscountServiceMock.previewBatchRateChange).toHaveBeenCalledWith({
      fundId: 2,
      productId: 5,
      effectiveFromDate: '2027-01-01',
      newFundingAnnualRate: 6.0,
      passToClient: false,
      dateFormat: 'yyyy-MM-dd',
      locale: 'en'
    });
    expect(component.ratePreviewItems.length).toBe(2);
    expect(component.eligibleRateChangeItems.map((i) => i.loanId)).toEqual([77]);

    // Apply with passToClient = false
    dialogMock.open.mockReturnValue({ afterClosed: () => of({ confirm: true }) });
    component.applyRateChange();

    expect(rediscountServiceMock.applyBatchRateChange).toHaveBeenCalledWith({
      fundId: 2,
      productId: 5,
      loanIds: [77],
      effectiveFromDate: '2027-01-01',
      newFundingAnnualRate: 6.0,
      passToClient: false,
      dateFormat: 'yyyy-MM-dd',
      locale: 'en'
    });

    // Now test passToClient = true
    const passThroughPreview = buildRatePreviewItem({
      loanId: 77,
      currentFundingRate: 7.0,
      currentClientRate: 9.5,
      projectedFundingRate: 6.5,
      projectedClientRate: 9.0,
      passToClient: true,
      eligible: true
    });
    rediscountServiceMock.previewBatchRateChange.mockReturnValue(of([passThroughPreview]));

    component.rateChangeForm.patchValue({
      newFundingAnnualRate: 6.5,
      passToClient: true
    });
    component.previewRateChange();
    expect(component.ratePreviewItems[0].projectedClientRate).toBe(9.0);

    component.applyRateChange();
    expect(rediscountServiceMock.applyBatchRateChange).toHaveBeenLastCalledWith({
      fundId: 2,
      productId: 5,
      loanIds: [77],
      effectiveFromDate: '2027-01-01',
      newFundingAnnualRate: 6.5,
      passToClient: true,
      dateFormat: 'yyyy-MM-dd',
      locale: 'en'
    });
    expect(rediscountServiceMock.getDueInstallments).toHaveBeenCalledTimes(3);
  });

  it('invalidates stale rate preview items whenever rateChangeForm values change', () => {
    rediscountServiceMock.previewBatchRateChange.mockReturnValue(of([buildRatePreviewItem()]));
    component.rateChangeForm.patchValue({
      effectiveFromDate: new Date(2027, 0, 1),
      newFundingAnnualRate: 6.0,
      passToClient: false
    });
    component.previewRateChange();
    expect(component.ratePreviewItems.length).toBe(1);
    expect(component.eligibleRateChangeItems.length).toBe(1);

    component.rateChangeForm.patchValue({ passToClient: true });
    expect(component.ratePreviewItems).toEqual([]);
    expect(component.eligibleRateChangeItems).toEqual([]);
  });

  it('uses .flex-100 and never .flex-fill on <table mat-table>', () => {
    const tables = Array.from(fixture.nativeElement.querySelectorAll('table[mat-table]')) as HTMLElement[];
    expect(tables.length).toBeGreaterThan(0);
    for (const table of tables) {
      expect(table.classList.contains('flex-100')).toBe(true);
      expect(table.classList.contains('flex-fill')).toBe(false);
    }
  });

  it('loads active ClientType code values and supports CLIENT_RATE preview, subset loanIds selection, and apply', () => {
    expect(systemServiceMock.getCodes).toHaveBeenCalledTimes(1);
    expect(systemServiceMock.getCodeValues).toHaveBeenCalledWith('16');
    expect(component.clientTypes.map((c) => c.name)).toEqual([
      'Empleado',
      'Ex-Empleado'
    ]);

    const eligible1 = buildRatePreviewItem({
      loanId: 77,
      loanAccountNo: '000000077',
      currentFundingRate: 7.0,
      currentClientRate: 9.5,
      projectedFundingRate: 7.0,
      projectedClientRate: 12.0,
      passToClient: true,
      eligible: true
    });
    const eligible2 = buildRatePreviewItem({
      loanId: 78,
      loanAccountNo: '000000078',
      currentFundingRate: 7.0,
      currentClientRate: 9.5,
      projectedFundingRate: 7.0,
      projectedClientRate: 12.0,
      passToClient: true,
      eligible: true
    });
    const ineligible = buildRatePreviewItem({
      loanId: 88,
      loanAccountNo: '000000088',
      eligible: false,
      ineligibleReason: 'error.msg.loan.rediscount.client.rate.below.funding.rate'
    });

    rediscountServiceMock.previewBatchClientRateChange.mockReturnValue(
      of([
        eligible1,
        eligible2,
        ineligible
      ])
    );

    component.rateChangeForm.patchValue({
      mode: 'CLIENT_RATE',
      fundId: 2,
      productId: 5,
      clientTypeId: 102,
      effectiveFromDate: new Date(2027, 0, 1),
      newClientAnnualRate: 12.0
    });

    expect(component.isClientRateMode).toBe(true);
    expect(component.displayedRatePreviewColumns[0]).toBe('select');
    expect(component.rateChangeForm.valid).toBe(true);

    component.previewRateChange();

    expect(rediscountServiceMock.previewBatchClientRateChange).toHaveBeenCalledWith({
      fundId: 2,
      productId: 5,
      clientTypeId: 102,
      effectiveFromDate: '2027-01-01',
      newClientAnnualRate: 12.0,
      dateFormat: 'yyyy-MM-dd',
      locale: 'en'
    });
    expect(component.ratePreviewItems.length).toBe(3);
    expect(component.getProjectedMargin(eligible1)).toBe(5);
    // Without subset selection, all eligible loanIds are targeted
    expect(component.targetRateChangeLoanIds).toEqual([
      77,
      78
    ]);

    // Selecting an ineligible row is ignored
    component.toggleRatePreviewRow(ineligible);
    expect(component.ratePreviewSelection.selected.length).toBe(0);

    // Selecting only eligible1 restricts loanIds to [77]
    component.toggleRatePreviewRow(eligible1);
    expect(component.targetRateChangeLoanIds).toEqual([77]);

    dialogMock.open.mockReturnValue({ afterClosed: () => of({ confirm: true }) });
    component.applyRateChange();

    expect(rediscountServiceMock.applyBatchClientRateChange).toHaveBeenCalledWith({
      fundId: 2,
      productId: 5,
      clientTypeId: 102,
      loanIds: [77],
      effectiveFromDate: '2027-01-01',
      newClientAnnualRate: 12.0,
      dateFormat: 'yyyy-MM-dd',
      locale: 'en'
    });
    expect(alertServiceMock.alert).toHaveBeenCalled();
  });
});
