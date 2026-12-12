/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { SelectionModel } from '@angular/cdk/collections';
import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { MatProgressBar } from '@angular/material/progress-bar';
import { MatRadioButton, MatRadioGroup } from '@angular/material/radio';
import { MatSlideToggle } from '@angular/material/slide-toggle';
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
import { MatTab, MatTabGroup } from '@angular/material/tabs';
import { MatTooltip } from '@angular/material/tooltip';
import { ActivatedRoute } from '@angular/router';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { TranslateService } from '@ngx-translate/core';
import { FormatNumberPipe } from '@pipes/format-number.pipe';
import { AlertService } from 'app/core/alert/alert.service';
import { Dates } from 'app/core/utils/dates';
import {
  RediscountBatchClientRateChangeRequest,
  RediscountBatchPayRequest,
  RediscountDueInstallmentItem,
  RediscountRateChangeMode,
  RediscountRateChangePreviewItem,
  RediscountRateChangeRequest
} from 'app/loans/models/loan-rediscount.model';
import {
  LoanRediscountService,
  RediscountClientRateChangePreviewQuery,
  RediscountDueInstallmentsQuery,
  RediscountRateChangePreviewQuery
} from 'app/loans/services/loan-rediscount.service';
import { SettingsService } from 'app/settings/settings.service';
import { SystemService } from 'app/system/system.service';
import { ConfirmationDialogComponent } from 'app/shared/confirmation-dialog/confirmation-dialog.component';
import { FormDialogComponent } from 'app/shared/form-dialog/form-dialog.component';
import { DatepickerBase } from 'app/shared/form-dialog/formfield/model/datepicker-base';
import { FormfieldBase } from 'app/shared/form-dialog/formfield/model/formfield-base';
import { InputBase } from 'app/shared/form-dialog/formfield/model/input-base';
import { SelectBase } from 'app/shared/form-dialog/formfield/model/select-base';
import { STANDALONE_SHARED_IMPORTS } from 'app/standalone-shared.module';
import { jsPDF, jsPDFOptions } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { catchError, of, switchMap } from 'rxjs';

@Component({
  selector: 'mifosx-rediscount-obligations',
  templateUrl: './rediscount-obligations.component.html',
  styleUrl: './rediscount-obligations.component.scss',
  imports: [
    ...STANDALONE_SHARED_IMPORTS,
    MatTabGroup,
    MatTab,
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
    MatSlideToggle,
    MatRadioGroup,
    MatRadioButton,
    MatTooltip,
    MatProgressBar,
    FaIconComponent,
    CurrencyPipe,
    DecimalPipe,
    FormatNumberPipe
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RediscountObligationsComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(FormBuilder);
  private readonly loanRediscountService = inject(LoanRediscountService);
  private readonly settingsService = inject(SettingsService);
  private readonly dateUtils = inject(Dates);
  private readonly dialog = inject(MatDialog);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly translateService = inject(TranslateService);
  private readonly alertService = inject(AlertService);
  private readonly systemService = inject(SystemService, { optional: true });

  funds: any[] = [];
  loanProducts: any[] = [];
  paymentTypes: any[] = [];
  clientTypes: any[] = [];

  filterForm!: FormGroup;
  rateChangeForm!: FormGroup;

  dueInstallments: RediscountDueInstallmentItem[] = [];
  selection = new SelectionModel<RediscountDueInstallmentItem>(true, []);
  ratePreviewItems: RediscountRateChangePreviewItem[] = [];
  ratePreviewSelection = new SelectionModel<RediscountRateChangePreviewItem>(true, []);

  isLoadingDue = false;
  isSubmittingBatchPay = false;
  isLoadingPreview = false;
  isApplyingRateChange = false;

  readonly dueColumns: string[] = [
    'select',
    'loanAccountNo',
    'clientName',
    'fundName',
    'productName',
    'installmentNumber',
    'dueDate',
    'fundingAnnualRate',
    'principalOutstanding',
    'interestOutstanding',
    'totalOutstanding',
    'overdue'
  ];

  readonly ratePreviewColumns: string[] = [
    'loanAccountNo',
    'clientName',
    'fundName',
    'productName',
    'currentFundingRate',
    'currentClientRate',
    'projectedFundingRate',
    'projectedClientRate',
    'projectedMargin',
    'affectedInstallmentsCount',
    'eligible',
    'ineligibleReason'
  ];

  ngOnInit(): void {
    this.initForms();

    this.route.data.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((data) => {
      this.funds = [...(data?.['funds'] ?? [])];
      this.loanProducts = [...(data?.['loanProducts'] ?? [])];
      this.paymentTypes = [...(data?.['paymentTypes'] ?? [])];
      this.cdr.markForCheck();
    });

    this.loadClientTypes();
    this.loadDueInstallments();
  }

  get selectedCount(): number {
    return this.selection.selected.length;
  }

  get selectedPrincipal(): number {
    return this.sumCents(this.selection.selected.map((item) => item.principalOutstanding));
  }

  get selectedInterest(): number {
    return this.sumCents(this.selection.selected.map((item) => item.interestOutstanding));
  }

  get selectedTotal(): number {
    return this.sumCents(this.selection.selected.map((item) => item.totalOutstanding));
  }

  get currencyCode(): string {
    return this.selection.selected[0]?.currencyCode || this.dueInstallments[0]?.currencyCode || 'USD';
  }

  get eligibleRateChangeItems(): RediscountRateChangePreviewItem[] {
    return this.ratePreviewItems.filter((item) => item.eligible);
  }

  get rateChangeMode(): RediscountRateChangeMode {
    return (this.rateChangeForm?.get('mode')?.value as RediscountRateChangeMode) || 'FUNDING_RATE';
  }

  get isClientRateMode(): boolean {
    return this.rateChangeMode === 'CLIENT_RATE';
  }

  get displayedRatePreviewColumns(): string[] {
    return this.isClientRateMode ? [
          'select',
          ...this.ratePreviewColumns
        ] : this.ratePreviewColumns;
  }

  get targetRateChangeLoanIds(): number[] {
    if (this.isClientRateMode && this.ratePreviewSelection.selected.length > 0) {
      return this.ratePreviewSelection.selected.map((item) => item.loanId);
    }
    return this.eligibleRateChangeItems.map((item) => item.loanId);
  }

  isAllEligibleRatePreviewSelected(): boolean {
    const eligible = this.eligibleRateChangeItems;
    return eligible.length > 0 && this.ratePreviewSelection.selected.length === eligible.length;
  }

  masterToggleRatePreview(): void {
    if (this.isAllEligibleRatePreviewSelected()) {
      this.ratePreviewSelection.clear();
    } else {
      this.ratePreviewSelection.clear();
      this.eligibleRateChangeItems.forEach((item) => this.ratePreviewSelection.select(item));
    }
    this.cdr.markForCheck();
  }

  toggleRatePreviewRow(item: RediscountRateChangePreviewItem): void {
    if (!item.eligible) {
      return;
    }
    this.ratePreviewSelection.toggle(item);
    this.cdr.markForCheck();
  }

  getProjectedMargin(item: RediscountRateChangePreviewItem): number {
    return Number((Number(item.projectedClientRate ?? 0) - Number(item.projectedFundingRate ?? 0)).toFixed(6));
  }

  formatIneligibleReason(reason?: string | null): string {
    if (!reason) {
      return '-';
    }
    const key = `labels.text.${reason}`;
    const translated = this.translateService.instant(key);
    return translated !== key ? translated : reason;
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

  toggleRow(row: RediscountDueInstallmentItem): void {
    this.selection.toggle(row);
    this.cdr.markForCheck();
  }

  loadDueInstallments(): void {
    const val = this.filterForm.value;
    const query: RediscountDueInstallmentsQuery = {
      includeOverdue: Boolean(val.includeOverdue)
    };

    if (val.fundId !== null && val.fundId !== undefined && val.fundId !== '') {
      query.fundId = Number(val.fundId);
    }
    if (val.productId !== null && val.productId !== undefined && val.productId !== '') {
      query.productId = Number(val.productId);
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

    this.loanRediscountService
      .getDueInstallments(query)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (items) => {
          this.dueInstallments = [...(items ?? [])];
          this.selection.clear();
          this.isLoadingDue = false;
          this.cdr.markForCheck();
        },
        error: () => {
          this.isLoadingDue = false;
          this.cdr.markForCheck();
        }
      });
  }

  exportCsv(): void {
    const rows = this.getExportRows();
    if (rows.length === 0) {
      return;
    }

    const headers = [
      this.translateService.instant('labels.inputs.Loan Account No'),
      this.translateService.instant('labels.inputs.Client Name'),
      this.translateService.instant('labels.inputs.Fund'),
      this.translateService.instant('labels.inputs.Product'),
      '#',
      this.translateService.instant('labels.inputs.Due Date'),
      `${this.translateService.instant('labels.inputs.Funding Rate')} (%)`,
      this.translateService.instant('labels.inputs.Principal'),
      this.translateService.instant('labels.inputs.Interest'),
      this.translateService.instant('labels.inputs.Total'),
      this.translateService.instant('labels.inputs.Overdue')
    ];

    const detailLines = rows.map((row) =>
      [
        row.loanAccountNo,
        row.clientName,
        row.fundName,
        row.productName,
        row.installmentNumber,
        this.formatDateArrayForExport(row.dueDate),
        Number(row.fundingAnnualRate ?? 0).toFixed(4),
        Number(row.principalOutstanding ?? 0).toFixed(2),
        Number(row.interestOutstanding ?? 0).toFixed(2),
        Number(row.totalOutstanding ?? 0).toFixed(2),
        row.overdue
          ? this.translateService.instant('labels.inputs.Yes')
          : this.translateService.instant('labels.inputs.No')
      ]
        .map((cell) => this.escapeCsvCell(cell))
        .join(',')
    );

    const totalPrincipal = this.sumCents(rows.map((r) => r.principalOutstanding));
    const totalInterest = this.sumCents(rows.map((r) => r.interestOutstanding));
    const totalAmount = this.sumCents(rows.map((r) => r.totalOutstanding));

    const totalsLine = [
      this.translateService.instant('labels.inputs.Total'),
      String(rows.length),
      '',
      '',
      '',
      '',
      '',
      totalPrincipal.toFixed(2),
      totalInterest.toFixed(2),
      totalAmount.toFixed(2),
      ''
    ]
      .map((cell) => this.escapeCsvCell(cell))
      .join(',');

    const csvContent = [
      headers.map((h) => this.escapeCsvCell(h)).join(','),
      ...detailLines,
      totalsLine
    ].join('\r\n');

    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const fileDate = this.dateUtils.formatDate(new Date(), Dates.DEFAULT_DATEFORMAT);
    this.downloadBlob(blob, `rediscount-obligations-${fileDate}.csv`);
  }

  exportPdf(): void {
    const rows = this.getExportRows();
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

    const title = this.translateService.instant('labels.heading.Rediscount Obligations Remittance');
    const tenant = this.settingsService.tenantIdentifier || 'default';
    const selectedFundId = this.filterForm.get('fundId')?.value;
    const selectedFund = this.funds.find((f) => f.id === selectedFundId);
    const fundLabel = selectedFund?.name || this.translateService.instant('labels.inputs.All');
    const cutoffRaw = this.filterForm.get('toDate')?.value || this.validBusinessDate;
    const cutoffDate = this.dateUtils.formatDate(cutoffRaw, this.dateFormat);

    doc.setFontSize(14);
    doc.text(title, 40, 40);

    doc.setFontSize(9);
    doc.text(`${this.translateService.instant('labels.inputs.Fund')}: ${fundLabel}   |   Tenant: ${tenant}`, 40, 58);
    doc.text(`${this.translateService.instant('labels.inputs.Cutoff Date')}: ${cutoffDate}`, 40, 74);

    const head = [
      [
        this.translateService.instant('labels.inputs.Loan Account No'),
        this.translateService.instant('labels.inputs.Client Name'),
        this.translateService.instant('labels.inputs.Fund'),
        this.translateService.instant('labels.inputs.Product'),
        '#',
        this.translateService.instant('labels.inputs.Due Date'),
        `${this.translateService.instant('labels.inputs.Funding Rate')} %`,
        this.translateService.instant('labels.inputs.Principal'),
        this.translateService.instant('labels.inputs.Interest'),
        this.translateService.instant('labels.inputs.Total')
      ]
    ];

    const body = rows.map((row) => [
      row.loanAccountNo,
      row.clientName,
      row.fundName,
      row.productName,
      String(row.installmentNumber),
      this.formatDateArrayForExport(row.dueDate),
      `${Number(row.fundingAnnualRate ?? 0).toFixed(4)}%`,
      Number(row.principalOutstanding ?? 0).toFixed(2),
      Number(row.interestOutstanding ?? 0).toFixed(2),
      Number(row.totalOutstanding ?? 0).toFixed(2)
    ]);

    const totalPrincipal = this.sumCents(rows.map((r) => r.principalOutstanding));
    const totalInterest = this.sumCents(rows.map((r) => r.interestOutstanding));
    const totalAmount = this.sumCents(rows.map((r) => r.totalOutstanding));

    const foot = [
      [
        this.translateService.instant('labels.inputs.Total'),
        `${rows.length}`,
        '',
        '',
        '',
        '',
        '',
        totalPrincipal.toFixed(2),
        totalInterest.toFixed(2),
        totalAmount.toFixed(2)
      ]
    ];

    autoTable(doc, {
      startY: 90,
      head,
      body,
      foot,
      styles: { fontSize: 8 },
      columnStyles: {
        4: { halign: 'center' },
        5: { halign: 'center' },
        6: { halign: 'right' },
        7: { halign: 'right' },
        8: { halign: 'right' },
        9: { halign: 'right' }
      }
    });

    const fileDate = this.dateUtils.formatDate(new Date(), Dates.DEFAULT_DATEFORMAT);
    doc.save(`rediscount-obligations-${fileDate}.pdf`);
  }

  openBatchPayDialog(): void {
    if (this.selection.selected.length === 0) {
      return;
    }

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
        options: { label: 'name', value: 'id', data: this.paymentTypes },
        required: false,
        order: 2
      }),
      new InputBase({
        controlName: 'referenceNumber',
        label: this.translateService.instant('labels.inputs.Reference Number'),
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

    const dialogRef = this.dialog.open(FormDialogComponent, {
      data: {
        title: this.translateService.instant('labels.heading.Batch Pay Rediscount Obligations'),
        formfields,
        pristine: false,
        layout: { columns: 1, columnWidth: 440, addButtonText: 'Submit' }
      }
    });

    dialogRef
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((response?: { data?: { value?: Record<string, any> } }) => {
        const value = response?.data?.value;
        if (!value) {
          return;
        }

        const payload: RediscountBatchPayRequest = {
          installmentIds: this.selection.selected.map((item) => item.installmentId),
          transactionDate: this.dateUtils.formatDate(value['transactionDate'], this.dateFormat),
          dateFormat: this.dateFormat,
          locale: this.locale
        };

        if (value['paymentTypeId'] !== null && value['paymentTypeId'] !== undefined && value['paymentTypeId'] !== '') {
          payload.paymentTypeId = Number(value['paymentTypeId']);
        }
        if (typeof value['referenceNumber'] === 'string' && value['referenceNumber'].trim() !== '') {
          payload.referenceNumber = value['referenceNumber'].trim();
        }
        if (typeof value['note'] === 'string' && value['note'].trim() !== '') {
          payload.note = value['note'].trim();
        }

        this.isSubmittingBatchPay = true;
        this.cdr.markForCheck();

        this.loanRediscountService
          .batchPayInstallments(payload)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: (result) => {
              this.isSubmittingBatchPay = false;
              this.alertService.alert({
                type: 'Rediscount Batch Pay',
                message: `${this.translateService.instant('labels.text.Batch payment completed')}: ${result?.installmentsCount ?? payload.installmentIds.length}`
              });
              this.loadDueInstallments();
              this.cdr.markForCheck();
            },
            error: () => {
              this.isSubmittingBatchPay = false;
              this.cdr.markForCheck();
            }
          });
      });
  }

  previewRateChange(): void {
    if (this.rateChangeForm.invalid) {
      this.rateChangeForm.markAllAsTouched();
      return;
    }

    const val = this.rateChangeForm.value;
    this.isLoadingPreview = true;
    this.cdr.markForCheck();

    if (this.isClientRateMode) {
      const query: RediscountClientRateChangePreviewQuery = {
        effectiveFromDate: this.dateUtils.formatDate(val.effectiveFromDate, this.dateFormat),
        newClientAnnualRate: Number(val.newClientAnnualRate),
        dateFormat: this.dateFormat,
        locale: this.locale
      };

      if (val.fundId !== null && val.fundId !== undefined && val.fundId !== '') {
        query.fundId = Number(val.fundId);
      }
      if (val.productId !== null && val.productId !== undefined && val.productId !== '') {
        query.productId = Number(val.productId);
      }
      if (val.clientTypeId !== null && val.clientTypeId !== undefined && val.clientTypeId !== '') {
        query.clientTypeId = Number(val.clientTypeId);
      }

      this.loanRediscountService
        .previewBatchClientRateChange(query)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (items) => {
            this.ratePreviewItems = [...(items ?? [])];
            this.ratePreviewSelection.clear();
            this.isLoadingPreview = false;
            this.cdr.markForCheck();
          },
          error: () => {
            this.isLoadingPreview = false;
            this.cdr.markForCheck();
          }
        });
      return;
    }

    const query: RediscountRateChangePreviewQuery = {
      effectiveFromDate: this.dateUtils.formatDate(val.effectiveFromDate, this.dateFormat),
      newFundingAnnualRate: Number(val.newFundingAnnualRate),
      passToClient: Boolean(val.passToClient),
      dateFormat: this.dateFormat,
      locale: this.locale
    };

    if (val.fundId !== null && val.fundId !== undefined && val.fundId !== '') {
      query.fundId = Number(val.fundId);
    }
    if (val.productId !== null && val.productId !== undefined && val.productId !== '') {
      query.productId = Number(val.productId);
    }

    this.loanRediscountService
      .previewBatchRateChange(query)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (items) => {
          this.ratePreviewItems = [...(items ?? [])];
          this.ratePreviewSelection.clear();
          this.isLoadingPreview = false;
          this.cdr.markForCheck();
        },
        error: () => {
          this.isLoadingPreview = false;
          this.cdr.markForCheck();
        }
      });
  }

  applyRateChange(): void {
    const targetIds = this.targetRateChangeLoanIds;
    if (this.rateChangeForm.invalid || targetIds.length === 0) {
      return;
    }

    const dialogRef = this.dialog.open(ConfirmationDialogComponent, {
      data: {
        heading: this.translateService.instant('labels.heading.Apply Batch Rate Change'),
        dialogContext: `${this.translateService.instant('labels.dialogContext.Are you sure you want to apply this rate change to')} ${targetIds.length} ${this.translateService.instant('labels.text.eligible loans')}`,
        type: 'Mild'
      }
    });

    dialogRef
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((response?: { confirm?: boolean }) => {
        if (!response?.confirm) {
          return;
        }

        const val = this.rateChangeForm.value;
        this.isApplyingRateChange = true;
        this.cdr.markForCheck();

        if (this.isClientRateMode) {
          const payload: RediscountBatchClientRateChangeRequest = {
            loanIds: targetIds,
            effectiveFromDate: this.dateUtils.formatDate(val.effectiveFromDate, this.dateFormat),
            newClientAnnualRate: Number(val.newClientAnnualRate),
            dateFormat: this.dateFormat,
            locale: this.locale
          };

          if (val.fundId !== null && val.fundId !== undefined && val.fundId !== '') {
            payload.fundId = Number(val.fundId);
          }
          if (val.productId !== null && val.productId !== undefined && val.productId !== '') {
            payload.productId = Number(val.productId);
          }
          if (val.clientTypeId !== null && val.clientTypeId !== undefined && val.clientTypeId !== '') {
            payload.clientTypeId = Number(val.clientTypeId);
          }

          this.loanRediscountService
            .applyBatchClientRateChange(payload)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
              next: (result) => {
                this.isApplyingRateChange = false;
                this.alertService.alert({
                  type: 'Rediscount Batch Rate Change',
                  message: `${this.translateService.instant('labels.text.Batch rate change applied')}: ${result?.updatedCount ?? targetIds.length}`
                });
                this.previewRateChange();
                this.loadDueInstallments();
                this.cdr.markForCheck();
              },
              error: () => {
                this.isApplyingRateChange = false;
                this.cdr.markForCheck();
              }
            });
          return;
        }

        const payload: RediscountRateChangeRequest = {
          loanIds: targetIds,
          effectiveFromDate: this.dateUtils.formatDate(val.effectiveFromDate, this.dateFormat),
          newFundingAnnualRate: Number(val.newFundingAnnualRate),
          passToClient: Boolean(val.passToClient),
          dateFormat: this.dateFormat,
          locale: this.locale
        };

        if (val.fundId !== null && val.fundId !== undefined && val.fundId !== '') {
          payload.fundId = Number(val.fundId);
        }
        if (val.productId !== null && val.productId !== undefined && val.productId !== '') {
          payload.productId = Number(val.productId);
        }

        this.loanRediscountService
          .applyBatchRateChange(payload)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: (result) => {
              this.isApplyingRateChange = false;
              this.alertService.alert({
                type: 'Rediscount Batch Rate Change',
                message: `${this.translateService.instant('labels.text.Batch rate change applied')}: ${result?.updatedCount ?? targetIds.length}`
              });
              this.previewRateChange();
              this.loadDueInstallments();
              this.cdr.markForCheck();
            },
            error: () => {
              this.isApplyingRateChange = false;
              this.cdr.markForCheck();
            }
          });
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

  private initForms(): void {
    this.filterForm = this.fb.group({
      fundId: [null],
      productId: [null],
      fromDate: [null],
      toDate: [null],
      includeOverdue: [true]
    });

    this.rateChangeForm = this.fb.group({
      mode: ['FUNDING_RATE'],
      fundId: [null],
      productId: [null],
      clientTypeId: [null],
      effectiveFromDate: [
        this.validBusinessDate,
        [Validators.required]
      ],
      newFundingAnnualRate: [
        null,
        [
          Validators.required,
          Validators.min(0.0001)
        ]
      ],
      passToClient: [false],
      newClientAnnualRate: [null]
    });

    this.rateChangeForm
      .get('mode')
      ?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((mode: RediscountRateChangeMode) => {
        this.applyBatchRateModeValidators(mode);
        this.ratePreviewItems = [];
        this.ratePreviewSelection.clear();
        this.cdr.markForCheck();
      });

    this.rateChangeForm.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if (this.ratePreviewItems.length > 0 || this.ratePreviewSelection.hasValue()) {
        this.ratePreviewItems = [];
        this.ratePreviewSelection.clear();
        this.cdr.markForCheck();
      }
    });
  }

  private applyBatchRateModeValidators(mode: RediscountRateChangeMode): void {
    const fundingCtrl = this.rateChangeForm.get('newFundingAnnualRate');
    const clientCtrl = this.rateChangeForm.get('newClientAnnualRate');
    if (mode === 'CLIENT_RATE') {
      fundingCtrl?.clearValidators();
      clientCtrl?.setValidators([
        Validators.required,
        Validators.min(0.0001)
      ]);
    } else {
      fundingCtrl?.setValidators([
        Validators.required,
        Validators.min(0.0001)
      ]);
      clientCtrl?.clearValidators();
    }
    fundingCtrl?.updateValueAndValidity({ emitEvent: false });
    clientCtrl?.updateValueAndValidity({ emitEvent: false });
  }

  private loadClientTypes(): void {
    if (!this.systemService) {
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
        this.cdr.markForCheck();
      });
  }

  private getExportRows(): RediscountDueInstallmentItem[] {
    return this.selection.selected.length > 0 ? this.selection.selected : this.dueInstallments;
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

  private formatDateArrayForExport(dateArray?: number[] | null): string {
    if (!Array.isArray(dateArray) || dateArray.length < 3) {
      return '';
    }
    const dateObj = new Date(dateArray[0], dateArray[1] - 1, dateArray[2]);
    return this.dateUtils.formatDate(dateObj, this.dateFormat);
  }

  private escapeCsvCell(value: string | number | null | undefined): string {
    const str = String(value ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }
}
