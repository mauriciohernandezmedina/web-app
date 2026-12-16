/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { SelectionModel } from '@angular/cdk/collections';
import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, FormGroup } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { MatProgressBar } from '@angular/material/progress-bar';
import {
  MatCell,
  MatCellDef,
  MatColumnDef,
  MatHeaderCell,
  MatHeaderCellDef,
  MatHeaderRow,
  MatHeaderRowDef,
  MatRow,
  MatRowDef,
  MatTable
} from '@angular/material/table';
import { MatTooltip } from '@angular/material/tooltip';
import { ActivatedRoute } from '@angular/router';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { TranslateService } from '@ngx-translate/core';
import { FormatNumberPipe } from '@pipes/format-number.pipe';
import { AlertService } from 'app/core/alert/alert.service';
import { Dates } from 'app/core/utils/dates';
import { SettingsService } from 'app/settings/settings.service';
import { ConfirmationDialogComponent } from 'app/shared/confirmation-dialog/confirmation-dialog.component';
import { FormDialogComponent } from 'app/shared/form-dialog/form-dialog.component';
import { DatepickerBase } from 'app/shared/form-dialog/formfield/model/datepicker-base';
import { FormfieldBase } from 'app/shared/form-dialog/formfield/model/formfield-base';
import { InputBase } from 'app/shared/form-dialog/formfield/model/input-base';
import { SelectBase } from 'app/shared/form-dialog/formfield/model/select-base';
import { STANDALONE_SHARED_IMPORTS } from 'app/standalone-shared.module';
import { SystemService } from 'app/system/system.service';
import * as ExcelJS from 'exceljs';
import { jsPDF, jsPDFOptions } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { catchError, of, switchMap } from 'rxjs';
import {
  PayrollBatchRepaymentRequest,
  PayrollDueInstallmentItem,
  PayrollDueInstallmentRow,
  PayrollDueInstallmentsQuery,
  PayrollPortfolioType
} from './payroll-batch-repayment.model';
import { PayrollBatchRepaymentService } from './payroll-batch-repayment.service';

const UNCLASSIFIED_CLIENT_TYPE_ID = -10;
const AMOUNT_REGEX = /^\d+(\.\d{1,2})?$/;

@Component({
  selector: 'mifosx-payroll-batch-repayment',
  templateUrl: './payroll-batch-repayment.component.html',
  styleUrl: './payroll-batch-repayment.component.scss',
  imports: [
    ...STANDALONE_SHARED_IMPORTS,
    MatTable,
    MatColumnDef,
    MatHeaderCellDef,
    MatHeaderCell,
    MatCellDef,
    MatCell,
    MatHeaderRowDef,
    MatHeaderRow,
    MatRowDef,
    MatRow,
    MatTooltip,
    MatProgressBar,
    FaIconComponent,
    CurrencyPipe,
    FormatNumberPipe
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PayrollBatchRepaymentComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(FormBuilder);
  private readonly payrollService = inject(PayrollBatchRepaymentService);
  private readonly settingsService = inject(SettingsService);
  private readonly dateUtils = inject(Dates);
  private readonly dialog = inject(MatDialog);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly translateService = inject(TranslateService);
  private readonly alertService = inject(AlertService);
  private readonly systemService = inject(SystemService, { optional: true });

  readonly unclassifiedClientTypeId = UNCLASSIFIED_CLIENT_TYPE_ID;

  offices: any[] = [];
  loanProducts: any[] = [];
  paymentTypes: any[] = [];
  clientTypes: any[] = [];

  filterForm!: FormGroup;

  dueInstallments: PayrollDueInstallmentRow[] = [];
  selection = new SelectionModel<PayrollDueInstallmentRow>(true, []);

  isLoadingDue = false;
  isSubmittingBatch = false;
  isExportingExcel = false;
  dateRangeError = false;

  readonly displayedColumns: string[] = [
    'select',
    'loanAccountNo',
    'clientName',
    'clientTypeName',
    'productName',
    'installmentNumber',
    'dueDate',
    'principalOutstanding',
    'interestOutstanding',
    'chargesOutstanding',
    'totalOutstanding',
    'amountToPay',
    'overdue'
  ];

  ngOnInit(): void {
    this.initForm();

    this.route.data.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((data) => {
      this.offices = [...(data?.['offices'] ?? [])];
      this.loanProducts = [...(data?.['loanProducts'] ?? [])];
      this.paymentTypes = [...(data?.['paymentTypes'] ?? [])];
      this.cdr.markForCheck();
    });

    this.loadClientTypesAndInitialDueInstallments();
  }

  get selectedCount(): number {
    return this.selection.selected.length;
  }

  get selectedUniqueLoansCount(): number {
    return new Set(this.selection.selected.map((row) => row.loanId)).size;
  }

  get selectedTotalOutstanding(): number {
    return this.sumCents(this.selection.selected.map((row) => row.totalOutstanding));
  }

  get selectedTotalAmountToPay(): number {
    return this.sumCents(this.selection.selected.map((row) => (this.isRowAmountValid(row) ? row.amountToPay : 0)));
  }

  get currencyCode(): string {
    return this.selection.selected[0]?.currencyCode || this.dueInstallments[0]?.currencyCode || 'HNL';
  }

  get hasInvalidDateRange(): boolean {
    const fromDate = this.toStartOfDay(this.filterForm?.get('fromDate')?.value);
    const toDate = this.toStartOfDay(this.filterForm?.get('toDate')?.value);
    return fromDate !== null && toDate !== null && fromDate.getTime() > toDate.getTime();
  }

  get areSelectedAmountsValid(): boolean {
    return this.selection.selected.every((row) => this.isRowAmountValid(row));
  }

  get canApplyBatchRepay(): boolean {
    return (
      this.selection.selected.length > 0 &&
      !this.isSubmittingBatch &&
      !this.isLoadingDue &&
      this.areSelectedAmountsValid
    );
  }

  isRowAmountValid(row: PayrollDueInstallmentRow): boolean {
    const raw = (row.amountToPayRaw ?? '').trim();
    if (!raw || !AMOUNT_REGEX.test(raw)) {
      return false;
    }
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0;
  }

  isRowAmountModified(row: PayrollDueInstallmentRow): boolean {
    if (!this.isRowAmountValid(row)) {
      return false;
    }
    return Math.round(Number(row.amountToPay ?? 0) * 100) !== Math.round(Number(row.totalOutstanding ?? 0) * 100);
  }

  updateRowAmount(row: PayrollDueInstallmentRow, rawValue: string | number | null | undefined): void {
    const normalizedRaw = rawValue === null || rawValue === undefined ? '' : String(rawValue);
    row.amountToPayRaw = normalizedRaw;
    const trimmed = normalizedRaw.trim();
    if (trimmed !== '' && AMOUNT_REGEX.test(trimmed)) {
      const parsed = Number(trimmed);
      row.amountToPay = Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed * 100) / 100 : null;
    } else {
      row.amountToPay = null;
    }
    this.cdr.markForCheck();
  }

  clearDateControl(controlName: 'fromDate' | 'toDate'): void {
    this.filterForm.get(controlName)?.setValue(null);
    this.dateRangeError = this.hasInvalidDateRange;
    this.cdr.markForCheck();
  }

  clearDates(): void {
    this.filterForm.patchValue({
      fromDate: null,
      toDate: null
    });
    this.dateRangeError = false;
    this.cdr.markForCheck();
  }

  isAllSelected(): boolean {
    const numSelected = this.selection.selected.length;
    const numRows = this.dueInstallments.length;
    return numRows > 0 && numSelected === numRows;
  }

  masterToggle(): void {
    if (this.isAllSelected()) {
      this.selection.clear();
    } else {
      this.dueInstallments.forEach((row) => this.selection.select(row));
    }
    this.cdr.markForCheck();
  }

  toggleRow(row: PayrollDueInstallmentRow): void {
    this.selection.toggle(row);
    this.cdr.markForCheck();
  }

  loadDueInstallments(): void {
    if (this.hasInvalidDateRange) {
      this.dateRangeError = true;
      this.cdr.markForCheck();
      return;
    }
    this.dateRangeError = false;

    const val = this.filterForm.value;
    const query: PayrollDueInstallmentsQuery = {};

    if (val.officeId !== null && val.officeId !== undefined && val.officeId !== '') {
      query.officeId = Number(val.officeId);
    }
    if (val.clientTypeId !== null && val.clientTypeId !== undefined && val.clientTypeId !== '') {
      query.clientTypeId = Number(val.clientTypeId);
    }
    if (val.productId !== null && val.productId !== undefined && val.productId !== '') {
      query.productId = Number(val.productId);
    }
    if (val.portfolioType) {
      query.portfolioType = val.portfolioType as PayrollPortfolioType;
    }

    const hasFromDate = Boolean(val.fromDate);
    const hasToDate = Boolean(val.toDate);
    if (hasFromDate) {
      query.fromDate = this.dateUtils.formatDate(val.fromDate, this.dateFormat);
    }
    if (hasToDate) {
      query.toDate = this.dateUtils.formatDate(val.toDate, this.dateFormat);
    }
    if (hasFromDate || hasToDate) {
      query.dateFormat = this.dateFormat;
      query.locale = this.locale;
    }

    this.isLoadingDue = true;
    this.cdr.markForCheck();

    this.payrollService
      .getDueInstallments(query)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (items) => {
          const rows = (items ?? []).map((item) => this.toRow(item));
          this.dueInstallments = [...rows];
          this.selection.clear();
          rows.forEach((row) => this.selection.select(row));
          this.isLoadingDue = false;
          this.cdr.markForCheck();
        },
        error: () => {
          this.isLoadingDue = false;
          this.cdr.markForCheck();
        }
      });
  }

  async exportExcel(): Promise<void> {
    const rows = this.selection.selected;
    if (rows.length === 0 || this.isExportingExcel) {
      return;
    }

    this.isExportingExcel = true;
    this.cdr.markForCheck();

    try {
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet(
        this.translateService.instant('labels.heading.Payroll Batch Repayment') || 'Payroll Batch Repayment'
      );

      const headers = [
        this.translateService.instant('labels.inputs.Loan Account No'),
        this.translateService.instant('labels.inputs.Client Name'),
        this.translateService.instant('labels.inputs.Client Type'),
        this.translateService.instant('labels.inputs.Product'),
        '#',
        this.translateService.instant('labels.inputs.Due Date'),
        this.translateService.instant('labels.inputs.Principal'),
        this.translateService.instant('labels.inputs.Interest'),
        this.translateService.instant('labels.inputs.Charges and Penalties'),
        this.translateService.instant('labels.inputs.Total Outstanding'),
        this.translateService.instant('labels.inputs.Amount to Pay'),
        this.translateService.instant('labels.inputs.Status')
      ];

      const headerRow = worksheet.addRow(headers);
      headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      headerRow.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF1F4E79' }
      };
      headerRow.alignment = { vertical: 'middle', horizontal: 'center' };

      const moneyColumns = [
        7,
        8,
        9,
        10,
        11
      ];

      for (const row of rows) {
        const amountToPay = this.isRowAmountValid(row) ? Number(row.amountToPay) : Number(row.totalOutstanding ?? 0);
        const detailRow = worksheet.addRow([
          row.loanAccountNo,
          row.clientName,
          row.clientTypeName || this.translateService.instant('labels.inputs.Unclassified'),
          row.productName,
          row.installmentNumber,
          this.formatDateForExport(row.dueDate),
          Number(row.principalOutstanding ?? 0),
          Number(row.interestOutstanding ?? 0),
          Number(row.chargesOutstanding ?? 0),
          Number(row.totalOutstanding ?? 0),
          amountToPay,
          row.overdue
            ? this.translateService.instant('labels.text.Overdue')
            : this.translateService.instant('labels.text.Current')
        ]);

        for (const colIdx of moneyColumns) {
          const cell = detailRow.getCell(colIdx);
          cell.numFmt = '#,##0.00';
          cell.alignment = { horizontal: 'right' };
        }
      }

      const totalPrincipal = this.sumCents(rows.map((r) => r.principalOutstanding));
      const totalInterest = this.sumCents(rows.map((r) => r.interestOutstanding));
      const totalCharges = this.sumCents(rows.map((r) => r.chargesOutstanding));
      const totalOutstanding = this.sumCents(rows.map((r) => r.totalOutstanding));
      const totalToPay = this.sumCents(
        rows.map((r) => (this.isRowAmountValid(r) ? r.amountToPay : r.totalOutstanding))
      );

      const totalRow = worksheet.addRow([
        'TOTAL',
        `${rows.length} (${this.selectedUniqueLoansCount})`,
        '',
        '',
        '',
        '',
        totalPrincipal,
        totalInterest,
        totalCharges,
        totalOutstanding,
        totalToPay,
        ''
      ]);
      totalRow.font = { bold: true };
      totalRow.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFE9EFF7' }
      };
      for (const colIdx of moneyColumns) {
        const cell = totalRow.getCell(colIdx);
        cell.numFmt = '#,##0.00';
        cell.alignment = { horizontal: 'right' };
      }

      const columnWidths = [
        16,
        28,
        18,
        24,
        8,
        14,
        15,
        15,
        15,
        16,
        16,
        12
      ];
      if (Array.isArray(worksheet.columns)) {
        worksheet.columns.forEach((col, idx) => {
          if (col && columnWidths[idx]) {
            col.width = columnWidths[idx];
          }
        });
      }

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      });
      const fileDate = this.dateUtils.formatDate(new Date(), Dates.DEFAULT_DATEFORMAT);
      this.downloadBlob(blob, `payroll-batch-repayment-${fileDate}.xlsx`);
    } finally {
      this.isExportingExcel = false;
      this.cdr.markForCheck();
    }
  }

  exportPdf(): void {
    const rows = this.selection.selected;
    if (rows.length === 0) {
      return;
    }

    const options: jsPDFOptions = {
      orientation: 'l',
      unit: 'pt',
      format: 'letter',
      precision: 2,
      compress: true
    };
    const doc = new jsPDF(options);

    const title = this.translateService.instant('labels.heading.Payroll Batch Repayment');
    const tenant = this.settingsService.tenantIdentifier || 'default';
    const fromVal = this.filterForm.get('fromDate')?.value;
    const toVal = this.filterForm.get('toDate')?.value;
    const fromLabel = fromVal
      ? this.dateUtils.formatDate(fromVal, this.dateFormat)
      : this.translateService.instant('labels.inputs.All');
    const toLabel = toVal
      ? this.dateUtils.formatDate(toVal, this.dateFormat)
      : this.translateService.instant('labels.inputs.All');

    doc.setFontSize(14);
    doc.text(title, 40, 40);

    doc.setFontSize(9);
    doc.text(
      `${this.translateService.instant('labels.inputs.From Date')}: ${fromLabel}   |   ${this.translateService.instant('labels.inputs.To Date')}: ${toLabel}   |   Tenant: ${tenant}`,
      40,
      58
    );

    const head = [
      [
        this.translateService.instant('labels.inputs.Loan Account No'),
        this.translateService.instant('labels.inputs.Client Name'),
        this.translateService.instant('labels.inputs.Client Type'),
        this.translateService.instant('labels.inputs.Product'),
        '#',
        this.translateService.instant('labels.inputs.Due Date'),
        this.translateService.instant('labels.inputs.Principal'),
        this.translateService.instant('labels.inputs.Interest'),
        this.translateService.instant('labels.inputs.Charges and Penalties'),
        this.translateService.instant('labels.inputs.Total Outstanding'),
        this.translateService.instant('labels.inputs.Amount to Pay')
      ]
    ];

    const body = rows.map((row) => {
      const amountToPay = this.isRowAmountValid(row) ? Number(row.amountToPay) : Number(row.totalOutstanding ?? 0);
      return [
        row.loanAccountNo,
        row.clientName,
        row.clientTypeName || this.translateService.instant('labels.inputs.Unclassified'),
        row.productName,
        String(row.installmentNumber),
        this.formatDateForExport(row.dueDate),
        Number(row.principalOutstanding ?? 0).toFixed(2),
        Number(row.interestOutstanding ?? 0).toFixed(2),
        Number(row.chargesOutstanding ?? 0).toFixed(2),
        Number(row.totalOutstanding ?? 0).toFixed(2),
        amountToPay.toFixed(2)
      ];
    });

    const totalPrincipal = this.sumCents(rows.map((r) => r.principalOutstanding));
    const totalInterest = this.sumCents(rows.map((r) => r.interestOutstanding));
    const totalCharges = this.sumCents(rows.map((r) => r.chargesOutstanding));
    const totalOutstanding = this.sumCents(rows.map((r) => r.totalOutstanding));
    const totalToPay = this.sumCents(rows.map((r) => (this.isRowAmountValid(r) ? r.amountToPay : r.totalOutstanding)));

    const foot = [
      [
        'TOTAL',
        `${rows.length}`,
        '',
        '',
        '',
        '',
        totalPrincipal.toFixed(2),
        totalInterest.toFixed(2),
        totalCharges.toFixed(2),
        totalOutstanding.toFixed(2),
        totalToPay.toFixed(2)
      ]
    ];

    autoTable(doc, {
      startY: 74,
      head,
      body,
      foot,
      styles: { fontSize: 7.5 },
      columnStyles: {
        4: { halign: 'center' },
        5: { halign: 'center' },
        6: { halign: 'right' },
        7: { halign: 'right' },
        8: { halign: 'right' },
        9: { halign: 'right' },
        10: { halign: 'right' }
      }
    });

    const fileDate = this.dateUtils.formatDate(new Date(), Dates.DEFAULT_DATEFORMAT);
    doc.save(`payroll-batch-repayment-${fileDate}.pdf`);
  }

  openBatchRepayDialog(): void {
    if (!this.canApplyBatchRepay) {
      return;
    }

    const defaultPaymentType = this.paymentTypes.find((pt) =>
      String(pt?.name ?? '')
        .toLowerCase()
        .includes('planilla')
    );

    const formfields: FormfieldBase[] = [
      new DatepickerBase({
        controlName: 'transactionDate',
        label: this.translateService.instant('labels.inputs.Transaction Date'),
        value: this.validBusinessDate,
        maxDate: this.settingsService.maxFutureDate,
        required: true,
        order: 1
      }),
      new SelectBase({
        controlName: 'paymentTypeId',
        label: this.translateService.instant('labels.inputs.Payment Type'),
        value: defaultPaymentType?.id ?? null,
        options: { label: 'name', value: 'id', data: this.paymentTypes },
        required: true,
        order: 2
      }),
      new InputBase({
        controlName: 'receiptNumber',
        label: this.translateService.instant('labels.inputs.Receipt Number'),
        type: 'text',
        required: false,
        order: 3
      }),
      new InputBase({
        controlName: 'note',
        label: this.translateService.instant('labels.inputs.Note'),
        type: 'text',
        required: false,
        order: 4
      })
    ];

    const formDialogRef = this.dialog.open(FormDialogComponent, {
      data: {
        title: this.translateService.instant('labels.heading.Apply Payroll Batch Repayment'),
        formfields,
        pristine: false,
        layout: { columns: 1, columnWidth: 440, addButtonText: 'Continue' }
      }
    });

    formDialogRef
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((response?: { data?: { value?: Record<string, any> } }) => {
        const value = response?.data?.value;
        if (!value) {
          return;
        }
        this.confirmAndSubmitBatch(value);
      });
  }

  protected downloadBlob(blob: Blob, filename: string): void {
    if (typeof window === 'undefined' || typeof URL.createObjectURL !== 'function') {
      return;
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  private confirmAndSubmitBatch(formValue: Record<string, any>): void {
    const selectedRows = [...this.selection.selected];
    const installmentsCount = selectedRows.length;
    const uniqueLoansCount = new Set(selectedRows.map((row) => row.loanId)).size;
    const totalAmount = this.sumCents(selectedRows.map((row) => row.amountToPay));

    const confirmRef = this.dialog.open(ConfirmationDialogComponent, {
      data: {
        heading: this.translateService.instant('labels.heading.Confirm Payroll Batch Repayment'),
        dialogContext: `${this.translateService.instant('labels.dialogContext.Confirm payroll batch repayment summary')}: ${installmentsCount} ${this.translateService.instant('labels.text.installments')} | ${uniqueLoansCount} ${this.translateService.instant('labels.text.unique loans')} | ${this.currencyCode} ${totalAmount.toFixed(2)}`,
        type: 'Mild'
      }
    });

    confirmRef
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((confirmResponse?: { confirm?: boolean }) => {
        if (!confirmResponse?.confirm) {
          return;
        }

        const payload: PayrollBatchRepaymentRequest = {
          transactionDate: this.dateUtils.formatDate(formValue['transactionDate'], this.dateFormat),
          paymentTypeId: Number(formValue['paymentTypeId']),
          dateFormat: this.dateFormat,
          locale: this.locale,
          items: selectedRows.map((row) => ({
            loanId: row.loanId,
            installmentId: row.installmentId,
            amount: Math.round(Number(row.amountToPay ?? 0) * 100) / 100
          }))
        };

        if (typeof formValue['receiptNumber'] === 'string' && formValue['receiptNumber'].trim() !== '') {
          payload.receiptNumber = formValue['receiptNumber'].trim();
        }
        if (typeof formValue['note'] === 'string' && formValue['note'].trim() !== '') {
          payload.note = formValue['note'].trim();
        }

        this.isSubmittingBatch = true;
        this.cdr.markForCheck();

        this.payrollService
          .batchRepay(payload)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: (result) => {
              this.isSubmittingBatch = false;
              const loansProcessed = result?.loansProcessed ?? uniqueLoansCount;
              const appliedTotal = Number(result?.totalAmount ?? totalAmount).toFixed(2);
              this.alertService.alert({
                type: 'Payroll Batch Repayment',
                message: `${this.translateService.instant('labels.text.Payroll batch repayment completed')}: ${loansProcessed} ${this.translateService.instant('labels.text.loans')} (${this.currencyCode} ${appliedTotal})`
              });
              this.loadDueInstallments();
              this.cdr.markForCheck();
            },
            error: () => {
              this.isSubmittingBatch = false;
              this.cdr.markForCheck();
            }
          });
      });
  }

  private initForm(): void {
    const bd = this.validBusinessDate;
    const endOfCurrentMonth = new Date(bd.getFullYear(), bd.getMonth() + 1, 0);

    this.filterForm = this.fb.group({
      officeId: [null],
      clientTypeId: [null],
      productId: [null],
      portfolioType: ['ALL'],
      fromDate: [null],
      toDate: [endOfCurrentMonth]
    });

    this.filterForm.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.dateRangeError = this.hasInvalidDateRange;
      this.cdr.markForCheck();
    });
  }

  private loadClientTypesAndInitialDueInstallments(): void {
    if (!this.systemService) {
      this.loadDueInstallments();
      return;
    }

    this.systemService
      .getCodes()
      .pipe(
        switchMap((codes: any[]) => {
          const clientTypeCode = (codes ?? []).find((c) => String(c?.name ?? '').toLowerCase() === 'clienttype');
          if (!clientTypeCode?.id) {
            return of([]);
          }
          return this.systemService!.getCodeValues(String(clientTypeCode.id));
        }),
        catchError(() => of([])),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((values: any[]) => {
        this.clientTypes = [...(values ?? []).filter((v) => v?.active !== false)];
        const employeeType = this.clientTypes.find((ct) => String(ct?.name ?? '').toLowerCase() === 'empleado');
        if (employeeType?.id !== undefined && employeeType?.id !== null) {
          this.filterForm.patchValue({ clientTypeId: employeeType.id }, { emitEvent: false });
        }
        this.cdr.markForCheck();
        this.loadDueInstallments();
      });
  }

  private toRow(item: PayrollDueInstallmentItem): PayrollDueInstallmentRow {
    const chargesOutstanding = this.sumCents([
      item.feesOutstanding,
      item.penaltyOutstanding
    ]);
    const total = Math.round(Number(item.totalOutstanding ?? 0) * 100) / 100;
    return {
      ...item,
      chargesOutstanding,
      amountToPay: total,
      amountToPayRaw: total.toFixed(2)
    };
  }

  private toStartOfDay(value: unknown): Date | null {
    if (!value) {
      return null;
    }
    const d = value instanceof Date ? value : new Date(value as string | number);
    if (isNaN(d.getTime())) {
      return null;
    }
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }

  private get validBusinessDate(): Date {
    const bd = this.settingsService.businessDate;
    return bd instanceof Date && !isNaN(bd.getTime()) ? bd : new Date();
  }

  private get dateFormat(): string {
    return this.settingsService.dateFormat || 'dd MMMM yyyy';
  }

  private get locale(): string {
    return this.settingsService.language?.code || 'en';
  }

  private sumCents(values: Array<number | null | undefined>): number {
    const totalCents = values.reduce((acc, value) => acc + Math.round(Number(value ?? 0) * 100), 0);
    return Math.round(totalCents) / 100;
  }

  private formatDateForExport(dateValue?: number[] | string | null): string {
    if (!dateValue) {
      return '';
    }
    if (Array.isArray(dateValue) && dateValue.length >= 3) {
      const dateObj = new Date(dateValue[0], dateValue[1] - 1, dateValue[2]);
      return this.dateUtils.formatDate(dateObj, this.dateFormat);
    }
    if (typeof dateValue === 'string') {
      return dateValue;
    }
    return '';
  }
}
