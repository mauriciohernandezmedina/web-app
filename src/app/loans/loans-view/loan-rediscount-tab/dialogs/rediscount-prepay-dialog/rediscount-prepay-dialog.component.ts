/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { CdkScrollable } from '@angular/cdk/scrolling';
import { CdkTextareaAutosize } from '@angular/cdk/text-field';
import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { AbstractControl, FormControl, FormGroup, ValidationErrors, ValidatorFn, Validators } from '@angular/forms';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle
} from '@angular/material/dialog';
import { RediscountPrepayRecalculationStrategy } from 'app/loans/models/loan-rediscount.model';
import { SettingsService } from 'app/settings/settings.service';
import { STANDALONE_SHARED_IMPORTS } from 'app/standalone-shared.module';

export interface RediscountPrepayDialogData {
  currencyCode: string;
  principalOutstanding: number;
  interestOutstanding: number;
  paymentTypeOptions: Array<{ id: number; name: string }>;
}

export interface RediscountPrepayDialogResult {
  confirm: boolean;
  transactionDate: Date;
  recalculationStrategy: RediscountPrepayRecalculationStrategy;
  principalAmount: number;
  interestAmount: number;
  paymentTypeId?: number | null;
  referenceNumber?: string | null;
  note?: string | null;
}

function positiveAmountValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const raw = control.value;
    if (raw === null || raw === undefined || raw === '') {
      return null;
    }
    const numeric = Number(raw);
    return Number.isFinite(numeric) && numeric > 0 ? null : { positive: true };
  };
}

@Component({
  selector: 'mifosx-rediscount-prepay-dialog',
  templateUrl: './rediscount-prepay-dialog.component.html',
  styleUrl: './rediscount-prepay-dialog.component.scss',
  imports: [
    ...STANDALONE_SHARED_IMPORTS,
    MatDialogTitle,
    CdkScrollable,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    CdkTextareaAutosize,
    CurrencyPipe
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RediscountPrepayDialogComponent {
  private readonly dialogRef =
    inject<MatDialogRef<RediscountPrepayDialogComponent, RediscountPrepayDialogResult>>(MatDialogRef);
  readonly data = inject<RediscountPrepayDialogData>(MAT_DIALOG_DATA);
  private readonly settingsService = inject(SettingsService);

  readonly maxDate = this.settingsService.maxFutureDate;
  readonly strategies: Array<{ value: RediscountPrepayRecalculationStrategy; labelKey: string }> = [
    { value: 'REDUCE_INSTALLMENT', labelKey: 'labels.inputs.Reduce Installment' },
    { value: 'REDUCE_TERM', labelKey: 'labels.inputs.Reduce Term' },
    { value: 'SYNC_CLIENT_SCHEDULE', labelKey: 'labels.inputs.Sync Client Schedule' }
  ];

  readonly prepayForm = new FormGroup({
    transactionDate: new FormControl<Date | null>(this.settingsService.businessDate ?? new Date(), [
      Validators.required
    ]),
    recalculationStrategy: new FormControl<RediscountPrepayRecalculationStrategy | null>('REDUCE_INSTALLMENT', [
      Validators.required
    ]),
    principalAmount: new FormControl<number | null>(null, [
      Validators.required,
      positiveAmountValidator(),
      ...(this.data?.principalOutstanding != null ? [Validators.max(this.data.principalOutstanding)] : [])
    ]),
    interestAmount: new FormControl<number | null>(0, [
      Validators.min(0),
      ...(this.data?.interestOutstanding != null ? [Validators.max(this.data.interestOutstanding)] : [])
    ]),
    paymentTypeId: new FormControl<number | null>(null),
    referenceNumber: new FormControl<string | null>(null),
    note: new FormControl<string | null>(null)
  });

  confirm(): void {
    if (this.prepayForm.invalid) {
      this.prepayForm.markAllAsTouched();
      return;
    }
    const raw = this.prepayForm.getRawValue();
    this.dialogRef.close({
      confirm: true,
      transactionDate: raw.transactionDate!,
      recalculationStrategy: raw.recalculationStrategy!,
      principalAmount: Number(raw.principalAmount),
      interestAmount: Number(raw.interestAmount ?? 0),
      paymentTypeId: raw.paymentTypeId,
      referenceNumber: raw.referenceNumber,
      note: raw.note
    });
  }
}
