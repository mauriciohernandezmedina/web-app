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
import {
  faExclamationTriangle,
  faFileExcel,
  faFilePdf,
  faMoneyBill,
  faSearch,
  faTimes
} from '@fortawesome/free-solid-svg-icons';
import { TranslateModule } from '@ngx-translate/core';
import { of } from 'rxjs';
import { AlertService } from 'app/core/alert/alert.service';
import { AuthenticationService } from 'app/core/authentication/authentication.service';
import { Dates } from 'app/core/utils/dates';
import { SettingsService } from 'app/settings/settings.service';
import { SystemService } from 'app/system/system.service';
import { environment } from '../../../environments/environment';
import { PayrollBatchRepaymentComponent } from './payroll-batch-repayment.component';
import { PayrollDueInstallmentItem } from './payroll-batch-repayment.model';
import { PayrollBatchRepaymentService } from './payroll-batch-repayment.service';

const mockExcelRows: any[][] = [];
const mockExcelCells: Record<string, any> = {};
const mockWriteBuffer = jest.fn().mockResolvedValue(new ArrayBuffer(8));
const mockAddRow = jest.fn((values: any[]) => {
  mockExcelRows.push(values);
  return {
    font: {},
    fill: {},
    alignment: {},
    getCell: jest.fn((idx: number) => {
      const key = `${mockExcelRows.length}:${idx}`;
      if (!mockExcelCells[key]) {
        mockExcelCells[key] = {};
      }
      return mockExcelCells[key];
    })
  };
});
const mockWorksheet = {
  addRow: mockAddRow,
  columns: Array.from({ length: 12 }, () => ({ width: 10 }))
};
const mockAddWorksheet = jest.fn(() => mockWorksheet);

jest.mock('exceljs', () => ({
  Workbook: jest.fn().mockImplementation(() => ({
    addWorksheet: mockAddWorksheet,
    xlsx: {
      writeBuffer: mockWriteBuffer
    }
  }))
}));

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

function buildInstallment(overrides: Partial<PayrollDueInstallmentItem> = {}): PayrollDueInstallmentItem {
  return {
    installmentId: 101,
    loanId: 77,
    loanAccountNo: '000000077',
    clientId: 9,
    clientName: 'Ana Perez',
    clientExternalId: 'EMP-001',
    clientTypeId: 101,
    clientTypeName: 'Empleado',
    officeId: 1,
    officeName: 'Head Office',
    productId: 5,
    productName: 'Préstamo Personal',
    rediscounted: false,
    currencyCode: 'HNL',
    installmentNumber: 1,
    dueDate: [
      2026,
      12,
      15
    ],
    principalOutstanding: 1000.01,
    interestOutstanding: 300.0,
    feesOutstanding: 20.0,
    penaltyOutstanding: 13.33,
    totalOutstanding: 1333.34,
    overdue: false,
    ...overrides
  };
}

describe('PayrollBatchRepaymentComponent', () => {
  const originalRbac = environment.productionModeEnableRBAC;
  let component: PayrollBatchRepaymentComponent;
  let fixture: ComponentFixture<PayrollBatchRepaymentComponent>;
  let payrollServiceMock: {
    getDueInstallments: jest.Mock;
    batchRepay: jest.Mock;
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

    mockExcelRows.length = 0;
    Object.keys(mockExcelCells).forEach((k) => delete mockExcelCells[k]);
    mockAddRow.mockClear();
    mockAddWorksheet.mockClear();
    mockWriteBuffer.mockClear();
    mockPdfSave.mockClear();
    mockPdfSetFontSize.mockClear();
    mockPdfText.mockClear();
    mockAutoTable.mockClear();

    payrollServiceMock = {
      getDueInstallments: jest.fn().mockReturnValue(of([])),
      batchRepay: jest.fn().mockReturnValue(
        of({
          transactionDate: [
            2026,
            12,
            15
          ],
          paymentTypeId: 2,
          receiptNumber: 'PLAN-2026-12',
          installmentsSelected: 2,
          loansProcessed: 1,
          totalAmount: 1000.01,
          transactions: [
            {
              loanId: 77,
              loanAccountNo: '000000077',
              clientName: 'Ana Perez',
              transactionId: 901,
              amount: 1000.01
            }
          ]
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
        PayrollBatchRepaymentComponent,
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
              offices: [{ id: 1, name: 'Head Office' }],
              loanProducts: [{ id: 5, name: 'Préstamo Personal' }],
              paymentTypes: [
                { id: 1, name: 'Efectivo' },
                { id: 2, name: 'Planilla' }
              ]
            })
          }
        },
        { provide: PayrollBatchRepaymentService, useValue: payrollServiceMock },
        { provide: SystemService, useValue: systemServiceMock },
        { provide: MatDialog, useValue: dialogMock },
        { provide: AlertService, useValue: alertServiceMock },
        {
          provide: SettingsService,
          useValue: {
            businessDate: new Date(2026, 11, 10),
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
                'READ_LOAN',
                'REPAYMENT_LOAN'
              ]
            })
          }
        }
      ]
    });

    const faLibrary = TestBed.inject(FaIconLibrary);
    faLibrary.addIcons(faSearch, faTimes, faFileExcel, faFilePdf, faMoneyBill, faExclamationTriangle);

    fixture = TestBed.createComponent(PayrollBatchRepaymentComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    environment.productionModeEnableRBAC = originalRbac;
    localStorage.removeItem('mifosXLanguage');
    TestBed.resetTestingModule();
  });

  it('loads active ClientTypes, preselects Empleado, defaults toDate to end of month, and queries due installments', () => {
    expect(systemServiceMock.getCodes).toHaveBeenCalledTimes(1);
    expect(systemServiceMock.getCodeValues).toHaveBeenCalledWith('16');
    expect(component.clientTypes.map((c) => c.name)).toEqual([
      'Empleado',
      'Ex-Empleado'
    ]);
    expect(component.filterForm.get('clientTypeId')?.value).toBe(101);
    expect(component.filterForm.get('fromDate')?.value).toBeNull();
    expect(component.filterForm.get('toDate')?.value).toEqual(new Date(2026, 11, 31));

    expect(payrollServiceMock.getDueInstallments).toHaveBeenCalledWith({
      clientTypeId: 101,
      portfolioType: 'ALL',
      toDate: '2026-12-31',
      dateFormat: 'yyyy-MM-dd',
      locale: 'en'
    });
  });

  it('uses .flex-100 and never .flex-fill on <table mat-table>', () => {
    const tables = Array.from(fixture.nativeElement.querySelectorAll('table[mat-table]')) as HTMLElement[];
    expect(tables.length).toBeGreaterThan(0);
    for (const table of tables) {
      expect(table.classList.contains('flex-100')).toBe(true);
      expect(table.classList.contains('flex-fill')).toBe(false);
    }
  });

  it('blocks query when fromDate > toDate and allows querying with empty dates after clearDates()', () => {
    payrollServiceMock.getDueInstallments.mockClear();

    component.filterForm.patchValue({
      fromDate: new Date(2026, 11, 25),
      toDate: new Date(2026, 11, 10)
    });

    expect(component.hasInvalidDateRange).toBe(true);
    component.loadDueInstallments();
    expect(component.dateRangeError).toBe(true);
    expect(payrollServiceMock.getDueInstallments).not.toHaveBeenCalled();

    component.clearDates();
    expect(component.hasInvalidDateRange).toBe(false);
    expect(component.dateRangeError).toBe(false);

    component.loadDueInstallments();
    expect(payrollServiceMock.getDueInstallments).toHaveBeenCalledWith({
      clientTypeId: 101,
      portfolioType: 'ALL'
    });
  });

  it('recalculates KPIs and unique loans when editing partial amounts and validates decimals', () => {
    const item1 = buildInstallment({
      installmentId: 201,
      loanId: 77,
      loanAccountNo: '000000077',
      totalOutstanding: 333.33
    });
    const item2 = buildInstallment({
      installmentId: 202,
      loanId: 77,
      loanAccountNo: '000000077',
      installmentNumber: 2,
      totalOutstanding: 666.68
    });
    const item3 = buildInstallment({
      installmentId: 203,
      loanId: 78,
      loanAccountNo: '000000078',
      totalOutstanding: 500.0
    });

    payrollServiceMock.getDueInstallments.mockReturnValue(
      of([
        item1,
        item2,
        item3
      ])
    );
    component.loadDueInstallments();

    // All 3 selected by default, 2 unique loans (77 and 78)
    expect(component.selectedCount).toBe(3);
    expect(component.selectedUniqueLoansCount).toBe(2);
    expect(component.selectedTotalOutstanding).toBe(1500.01);
    expect(component.selectedTotalAmountToPay).toBe(1500.01);
    expect(component.canApplyBatchRepay).toBe(true);

    // Edit partial amount on item3 from 500.00 to 250.55
    const row3 = component.dueInstallments[2];
    component.updateRowAmount(row3, '250.55');
    expect(component.isRowAmountValid(row3)).toBe(true);
    expect(component.isRowAmountModified(row3)).toBe(true);
    expect(component.selectedTotalOutstanding).toBe(1500.01);
    expect(component.selectedTotalAmountToPay).toBe(1250.56);
    expect(component.canApplyBatchRepay).toBe(true);

    // Invalid 3-decimal amount disables batch apply
    component.updateRowAmount(row3, '250.555');
    expect(component.isRowAmountValid(row3)).toBe(false);
    expect(component.canApplyBatchRepay).toBe(false);

    // Invalid <= 0 amount disables batch apply
    component.updateRowAmount(row3, '0');
    expect(component.isRowAmountValid(row3)).toBe(false);
    expect(component.canApplyBatchRepay).toBe(false);

    // Restore valid amount
    component.updateRowAmount(row3, '250.55');
    expect(component.canApplyBatchRepay).toBe(true);
  });

  it('exports selected rows with edited amounts to Excel (.xlsx) via ExcelJS and to PDF', async () => {
    const item1 = buildInstallment({
      installmentId: 301,
      loanId: 77,
      principalOutstanding: 1000.01,
      interestOutstanding: 300.0,
      feesOutstanding: 20.0,
      penaltyOutstanding: 13.33,
      totalOutstanding: 1333.34
    });
    const item2 = buildInstallment({
      installmentId: 302,
      loanId: 78,
      loanAccountNo: '000000078',
      totalOutstanding: 400.0
    });

    payrollServiceMock.getDueInstallments.mockReturnValue(
      of([
        item1,
        item2
      ])
    );
    component.loadDueInstallments();

    // Deselect item2 and edit item1 to partial 900.50
    component.toggleRow(component.dueInstallments[1]);
    component.updateRowAmount(component.dueInstallments[0], '900.50');

    const downloadSpy = jest.spyOn(component as any, 'downloadBlob').mockImplementation(() => {});

    await component.exportExcel();

    expect(mockAddWorksheet).toHaveBeenCalledTimes(1);
    // 1 header row + 1 selected detail row + 1 TOTAL row
    expect(mockExcelRows.length).toBe(3);
    expect(mockExcelRows[1][10]).toBe(900.5);
    expect(mockExcelRows[2][0]).toBe('TOTAL');
    expect(mockExcelRows[2][10]).toBe(900.5);
    expect(mockWriteBuffer).toHaveBeenCalledTimes(1);
    expect(downloadSpy).toHaveBeenCalledTimes(1);
    const [
      blob,
      filename
    ] = downloadSpy.mock.calls[0] as [
      Blob,
      string
    ];
    expect(blob).toBeInstanceOf(Blob);
    expect(filename).toMatch(/^payroll-batch-repayment-\d{4}-\d{2}-\d{2}\.xlsx$/);

    component.exportPdf();
    expect(mockAutoTable).toHaveBeenCalledTimes(1);
    const autoTableArg = mockAutoTable.mock.calls[0][1];
    expect(autoTableArg.body.length).toBe(1);
    expect(autoTableArg.foot[0]).toContain('900.50');
    expect(mockPdfSave).toHaveBeenCalledTimes(1);
  });

  it('preselects Planilla payment type, confirms summary, submits batchRepay, and reloads immutably', () => {
    const item1 = buildInstallment({ installmentId: 401, loanId: 77, totalOutstanding: 333.33 });
    const item2 = buildInstallment({ installmentId: 402, loanId: 77, installmentNumber: 2, totalOutstanding: 666.68 });
    const remaining = buildInstallment({ installmentId: 403, loanId: 79, loanAccountNo: '000000079' });

    payrollServiceMock.getDueInstallments.mockReturnValue(
      of([
        item1,
        item2
      ])
    );
    component.loadDueInstallments();
    const previousRef = component.dueInstallments;

    // Edit item2 to partial 500.00
    component.updateRowAmount(component.dueInstallments[1], '500.00');

    payrollServiceMock.getDueInstallments.mockReturnValue(of([remaining]));

    dialogMock.open
      .mockReturnValueOnce({
        afterClosed: () =>
          of({
            data: {
              value: {
                transactionDate: new Date(2026, 11, 15),
                paymentTypeId: 2,
                receiptNumber: 'PLAN-2026-12',
                note: 'Planilla Diciembre'
              }
            }
          })
      })
      .mockReturnValueOnce({
        afterClosed: () => of({ confirm: true })
      });

    component.openBatchRepayDialog();

    // First dialog should preselect paymentTypeId = 2 ('Planilla')
    const firstDialogData = dialogMock.open.mock.calls[0][1].data;
    const paymentTypeField = firstDialogData.formfields.find((f: any) => f.controlName === 'paymentTypeId');
    expect(paymentTypeField.value).toBe(2);

    // Second dialog is ConfirmationDialogComponent
    expect(dialogMock.open).toHaveBeenCalledTimes(2);
    const confirmDialogData = dialogMock.open.mock.calls[1][1].data;
    expect(confirmDialogData.dialogContext).toContain('2');
    expect(confirmDialogData.dialogContext).toContain('1');
    expect(confirmDialogData.dialogContext).toContain('833.33');

    expect(payrollServiceMock.batchRepay).toHaveBeenCalledWith({
      transactionDate: '2026-12-15',
      paymentTypeId: 2,
      receiptNumber: 'PLAN-2026-12',
      note: 'Planilla Diciembre',
      dateFormat: 'yyyy-MM-dd',
      locale: 'en',
      items: [
        { loanId: 77, installmentId: 401, amount: 333.33 },
        { loanId: 77, installmentId: 402, amount: 500 }
      ]
    });

    expect(alertServiceMock.alert).toHaveBeenCalled();
    expect(component.dueInstallments).not.toBe(previousRef);
    expect(component.dueInstallments.length).toBe(1);
    expect(component.dueInstallments[0].installmentId).toBe(403);
  });
});
