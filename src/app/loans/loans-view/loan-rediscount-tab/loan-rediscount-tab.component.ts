/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { CurrencyPipe, DecimalPipe, NgClass } from '@angular/common';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  OnInit,
  ViewChild,
  inject
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatIconButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatPaginator } from '@angular/material/paginator';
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
  MatTable,
  MatTableDataSource
} from '@angular/material/table';
import { MatTooltip } from '@angular/material/tooltip';
import { ActivatedRoute } from '@angular/router';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { TranslateService } from '@ngx-translate/core';
import { DatetimeFormatPipe } from '@pipes/datetime-format.pipe';
import { FormatNumberPipe } from '@pipes/format-number.pipe';
import { Dates } from 'app/core/utils/dates';
import {
  LoanRediscountInstallment,
  LoanRediscountObligationData,
  LoanRediscountRateHistory,
  LoanRediscountTransaction
} from 'app/loans/models/loan-rediscount.model';
import { LoanRediscountCommand, LoanRediscountService } from 'app/loans/services/loan-rediscount.service';
import { SettingsService } from 'app/settings/settings.service';
import { ConfirmationDialogComponent } from 'app/shared/confirmation-dialog/confirmation-dialog.component';
import { STANDALONE_SHARED_IMPORTS } from 'app/standalone-shared.module';
import { LoanAccountTabBaseComponent } from '../loan-account-tab-base.component';
import {
  RediscountPrepayDialogComponent,
  RediscountPrepayDialogData,
  RediscountPrepayDialogResult
} from './dialogs/rediscount-prepay-dialog/rediscount-prepay-dialog.component';
import {
  RediscountRateChangeDialogComponent,
  RediscountRateChangeDialogData,
  RediscountRateChangeDialogResult
} from './dialogs/rediscount-rate-change-dialog/rediscount-rate-change-dialog.component';

@Component({
  selector: 'mifosx-loan-rediscount-tab',
  templateUrl: './loan-rediscount-tab.component.html',
  styleUrl: './loan-rediscount-tab.component.scss',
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
    MatPaginator,
    MatIconButton,
    MatTooltip,
    FaIconComponent,
    CurrencyPipe,
    DecimalPipe,
    NgClass,
    FormatNumberPipe,
    DatetimeFormatPipe
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LoanRediscountTabComponent extends LoanAccountTabBaseComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly dialog = inject(MatDialog);
  private readonly translateService = inject(TranslateService);
  private readonly settingsService = inject(SettingsService);
  private readonly dateUtils = inject(Dates);
  private readonly loanRediscountService = inject(LoanRediscountService);

  loanId = '';
  rediscountData: LoanRediscountObligationData | null = null;
  installments: LoanRediscountInstallment[] = [];
  transactions: LoanRediscountTransaction[] = [];
  rateHistory: LoanRediscountRateHistory[] = [];

  readonly installmentsDataSource = new MatTableDataSource<LoanRediscountInstallment>([]);
  readonly transactionsDataSource = new MatTableDataSource<LoanRediscountTransaction>([]);
  readonly rateHistoryDataSource = new MatTableDataSource<LoanRediscountRateHistory>([]);

  @ViewChild('transactionsPaginator')
  set transactionsPaginator(paginator: MatPaginator | undefined) {
    if (paginator && this.transactionsDataSource.paginator !== paginator) {
      this.transactionsDataSource.paginator = paginator;
    }
  }

  @ViewChild('rateHistoryPaginator')
  set rateHistoryPaginator(paginator: MatPaginator | undefined) {
    if (paginator && this.rateHistoryDataSource.paginator !== paginator) {
      this.rateHistoryDataSource.paginator = paginator;
    }
  }

  @ViewChild('schedulePaginator')
  set schedulePaginator(paginator: MatPaginator | undefined) {
    if (paginator && this.installmentsDataSource.paginator !== paginator) {
      this.installmentsDataSource.paginator = paginator;
    }
  }

  readonly scheduleColumns: string[] = [
    'installmentNumber',
    'fromDate',
    'dueDate',
    'principalAmount',
    'interestCharged',
    'totalDue',
    'principalCompleted',
    'interestCompleted',
    'totalOutstanding',
    'fundingAnnualRate',
    'obligationsMet'
  ];

  readonly transactionColumns: string[] = [
    'id',
    'transactionDate',
    'transactionTypeCode',
    'amount',
    'principalPortion',
    'interestPortion',
    'outstandingBalance',
    'paymentTypeName',
    'batchReference',
    'recalculationStrategy',
    'reversed',
    'actions'
  ];

  readonly rateHistoryColumns: string[] = [
    'effectiveFromDate',
    'fundingAnnualRate',
    'clientAnnualRate',
    'margin',
    'passToClient',
    'createdOnUtc'
  ];

  ngOnInit(): void {
    this.route.data
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((data: { loanRediscountData?: LoanRediscountObligationData }) => {
        const resolved = data?.loanRediscountData ?? null;
        this.loanId =
          this.route.snapshot.paramMap.get('loanId') ||
          this.route.parent?.snapshot.paramMap.get('loanId') ||
          (resolved?.loanId != null ? String(resolved.loanId) : '');
        this.applyData(resolved);
      });
  }

  get currencyCode(): string {
    return this.rediscountData?.currencyCode || 'USD';
  }

  get totalOutstanding(): number {
    return (
      Number(this.rediscountData?.principalOutstanding ?? 0) + Number(this.rediscountData?.interestOutstanding ?? 0)
    );
  }

  get canPrepay(): boolean {
    return this.rediscountData?.status === 300 && Number(this.rediscountData?.principalOutstanding ?? 0) > 0;
  }

  get canChangeRate(): boolean {
    return this.rediscountData?.status === 300;
  }

  get latestActiveTransactionId(): number | null {
    const active = this.transactions.filter((tx) => !tx.reversed);
    if (active.length === 0) {
      return null;
    }
    const sorted = [...active].sort((a, b) => {
      const dateCmp = this.compareDateArrays(a.transactionDate, b.transactionDate);
      if (dateCmp !== 0) {
        return dateCmp;
      }
      return (a.id ?? 0) - (b.id ?? 0);
    });
    return sorted[sorted.length - 1]?.id ?? null;
  }

  get statusBadgeClass(): string {
    switch (this.rediscountData?.status) {
      case 100:
        return 'status-pending';
      case 300:
        return 'status-active';
      case 600:
        return 'status-closed';
      case 700:
        return 'status-overpaid';
      default:
        return 'status-default';
    }
  }

  canViewJournalEntry(tx: LoanRediscountTransaction): boolean {
    return Boolean(tx?.journalTransactionId && tx.journalTransactionId.trim() !== '');
  }

  viewJournalEntry(tx: LoanRediscountTransaction): void {
    const journalTxId = tx?.journalTransactionId?.trim();
    if (!journalTxId) {
      return;
    }
    this.router.navigate([
      '/',
      'accounting',
      'journal-entries',
      'transactions',
      'view',
      journalTxId
    ]);
  }

  canUndoTransaction(tx: LoanRediscountTransaction): boolean {
    if (!tx || tx.reversed || tx.transactionType === 1) {
      return false;
    }
    return tx.id === this.latestActiveTransactionId;
  }

  reloadRediscount(): void {
    if (!this.loanId) {
      return;
    }
    this.loanRediscountService
      .getLoanRediscount(this.loanId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((data) => {
        this.applyData(data);
      });
  }

  openPrepayDialog(): void {
    const dialogData: RediscountPrepayDialogData = {
      currencyCode: this.currencyCode,
      principalOutstanding: Number(this.rediscountData?.principalOutstanding ?? 0),
      interestOutstanding: Number(this.rediscountData?.interestOutstanding ?? 0),
      paymentTypeOptions: this.rediscountData?.paymentTypeOptions ?? []
    };

    const dialogRef = this.dialog.open<
      RediscountPrepayDialogComponent,
      RediscountPrepayDialogData,
      RediscountPrepayDialogResult
    >(RediscountPrepayDialogComponent, {
      width: '480px',
      data: dialogData
    });

    dialogRef
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((result) => {
        if (!result?.confirm) {
          return;
        }
        const payload: Record<string, unknown> = {
          transactionDate: this.formatPayloadDate(result.transactionDate),
          recalculationStrategy: result.recalculationStrategy,
          principalAmount: Number(result.principalAmount),
          interestAmount: Number(result.interestAmount ?? 0),
          dateFormat: this.dateFormat,
          locale: this.locale
        };
        this.appendOptionalFields(payload, result as unknown as Record<string, unknown>);
        this.executeCommand('prepay', payload);
      });
  }

  openChangeRateDialog(): void {
    const dialogData: RediscountRateChangeDialogData = {
      currentFundingRate: Number(this.rediscountData?.currentFundingRate ?? 0),
      currentClientRate: Number(this.rediscountData?.currentClientRate ?? 0),
      currentMargin: Number(this.rediscountData?.currentMargin ?? 0)
    };

    const dialogRef = this.dialog.open<
      RediscountRateChangeDialogComponent,
      RediscountRateChangeDialogData,
      RediscountRateChangeDialogResult
    >(RediscountRateChangeDialogComponent, {
      width: '500px',
      data: dialogData
    });

    dialogRef
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((result) => {
        if (!result?.confirm) {
          return;
        }
        const effectiveFromDate = result.payload?.effectiveFromDate ?? result.effectiveFromDate;
        if (result.mode === 'CLIENT_RATE') {
          const payload: Record<string, unknown> = {
            effectiveFromDate: this.formatPayloadDate(effectiveFromDate),
            newClientAnnualRate: Number(result.payload?.newClientAnnualRate ?? result.newClientAnnualRate),
            dateFormat: this.dateFormat,
            locale: this.locale
          };
          this.executeCommand('changeClientRate', payload);
          return;
        }
        const payload: Record<string, unknown> = {
          effectiveFromDate: this.formatPayloadDate(effectiveFromDate),
          newFundingAnnualRate: Number(result.payload?.newFundingAnnualRate ?? result.newFundingAnnualRate),
          passToClient: Boolean(result.payload?.passToClient ?? result.passToClient),
          dateFormat: this.dateFormat,
          locale: this.locale
        };
        this.executeCommand('changeRate', payload);
      });
  }

  undoTransaction(tx: LoanRediscountTransaction): void {
    const dialogRef = this.dialog.open(ConfirmationDialogComponent, {
      data: {
        heading: this.translateService.instant('labels.heading.Undo Transaction'),
        dialogContext: `${this.translateService.instant('labels.dialogContext.Are you sure you want to undo this rediscount transaction')} (#${tx.id})?`,
        type: 'Mild'
      }
    });

    dialogRef
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((response?: { confirm?: boolean }) => {
        if (!response?.confirm || !this.loanId) {
          return;
        }
        this.loanRediscountService
          .undoRediscountTransaction(this.loanId, tx.id)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe(() => {
            this.reloadRediscount();
          });
      });
  }

  private applyData(data: LoanRediscountObligationData | null): void {
    this.rediscountData = data;
    this.installments = [...(data?.installments ?? [])];
    this.transactions = [...(data?.transactions ?? [])];
    this.rateHistory = [...(data?.rateHistory ?? [])];
    this.installmentsDataSource.data = this.installments;
    this.transactionsDataSource.data = this.transactions;
    this.rateHistoryDataSource.data = this.rateHistory;
    this.cdr.markForCheck();
  }

  private executeCommand(command: LoanRediscountCommand, payload: Record<string, unknown>): void {
    if (!this.loanId) {
      return;
    }
    this.loanRediscountService
      .executeLoanRediscountCommand(this.loanId, command, payload)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        if ((command === 'changeRate' && Boolean(payload['passToClient'])) || command === 'changeClientRate') {
          super.reload();
        } else {
          this.reloadRediscount();
        }
        this.cdr.markForCheck();
      });
  }

  private get dateFormat(): string {
    return this.settingsService.dateFormat || 'dd MMMM yyyy';
  }

  private get locale(): string {
    return this.settingsService.language?.code || 'en';
  }

  private formatPayloadDate(dateValue: Date | string): string {
    return this.dateUtils.formatDate(dateValue, this.dateFormat);
  }

  private appendOptionalFields(target: Record<string, unknown>, source: Record<string, unknown>): void {
    if (source['paymentTypeId'] !== null && source['paymentTypeId'] !== undefined && source['paymentTypeId'] !== '') {
      target['paymentTypeId'] = Number(source['paymentTypeId']);
    }
    if (typeof source['referenceNumber'] === 'string' && source['referenceNumber'].trim() !== '') {
      target['referenceNumber'] = source['referenceNumber'].trim();
    }
    if (typeof source['note'] === 'string' && source['note'].trim() !== '') {
      target['note'] = source['note'].trim();
    }
  }

  private compareDateArrays(a?: number[] | null, b?: number[] | null): number {
    const [
      ay = 0,
      am = 0,
      ad = 0
    ] = a ?? [];
    const [
      by = 0,
      bm = 0,
      bd = 0
    ] = b ?? [];
    if (ay !== by) return ay - by;
    if (am !== bm) return am - bm;
    return ad - bd;
  }
}
