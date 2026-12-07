/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { CdkScrollable } from '@angular/cdk/scrolling';
import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormControl, FormGroup, ValidationErrors, Validators } from '@angular/forms';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle
} from '@angular/material/dialog';
import { MatRadioButton, MatRadioGroup } from '@angular/material/radio';
import { SettingsService } from 'app/settings/settings.service';
import { STANDALONE_SHARED_IMPORTS } from 'app/standalone-shared.module';

export interface RediscountRateChangeDialogData {
  currentFundingRate: number;
  currentClientRate: number;
  currentMargin: number;
}

export interface RediscountRateChangeDialogResult {
  confirm: boolean;
  effectiveFromDate: Date;
  newFundingAnnualRate: number;
  passToClient: boolean;
}

@Component({
  selector: 'mifosx-rediscount-rate-change-dialog',
  templateUrl: './rediscount-rate-change-dialog.component.html',
  styleUrl: './rediscount-rate-change-dialog.component.scss',
  imports: [
    ...STANDALONE_SHARED_IMPORTS,
    MatDialogTitle,
    CdkScrollable,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatRadioGroup,
    MatRadioButton,
    DecimalPipe
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RediscountRateChangeDialogComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialogRef =
    inject<MatDialogRef<RediscountRateChangeDialogComponent, RediscountRateChangeDialogResult>>(MatDialogRef);
  readonly data = inject<RediscountRateChangeDialogData>(MAT_DIALOG_DATA);
  private readonly settingsService = inject(SettingsService);

  readonly maxDate = this.settingsService.maxFutureDate;

  readonly rateChangeForm = new FormGroup({
    effectiveFromDate: new FormControl<Date | null>(this.settingsService.businessDate ?? new Date(), [
      Validators.required
    ]),
    newFundingAnnualRate: new FormControl<number | null>(this.data?.currentFundingRate ?? null, [
      Validators.required,
      Validators.min(0.0001),
      (control: AbstractControl): ValidationErrors | null => this.validateNotExceedingClientRate(control)
    ]),
    passToClient: new FormControl<boolean>(false, { nonNullable: true })
  });

  constructor() {
    this.rateChangeForm.controls.passToClient.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.rateChangeForm.controls.newFundingAnnualRate.updateValueAndValidity();
    });
  }

  get projectedClientRate(): number {
    const currentClientRate = Number(this.data?.currentClientRate ?? 0);
    const currentMargin = Number(this.data?.currentMargin ?? 0);
    const rawRate = this.rateChangeForm.controls.newFundingAnnualRate.value;
    if (rawRate === null || rawRate === undefined || Number(rawRate) <= 0) {
      return currentClientRate;
    }
    if (this.rateChangeForm.controls.passToClient.value) {
      return this.roundRate(Number(rawRate) + currentMargin);
    }
    return this.roundRate(currentClientRate);
  }

  get projectedMargin(): number {
    const currentClientRate = Number(this.data?.currentClientRate ?? 0);
    const currentMargin = Number(this.data?.currentMargin ?? 0);
    const rawRate = this.rateChangeForm.controls.newFundingAnnualRate.value;
    if (rawRate === null || rawRate === undefined || Number(rawRate) <= 0) {
      return this.roundRate(currentMargin);
    }
    if (this.rateChangeForm.controls.passToClient.value) {
      return this.roundRate(currentMargin);
    }
    return this.roundRate(currentClientRate - Number(rawRate));
  }

  confirm(): void {
    if (this.rateChangeForm.invalid) {
      this.rateChangeForm.markAllAsTouched();
      return;
    }
    const raw = this.rateChangeForm.getRawValue();
    this.dialogRef.close({
      confirm: true,
      effectiveFromDate: raw.effectiveFromDate!,
      newFundingAnnualRate: Number(raw.newFundingAnnualRate),
      passToClient: raw.passToClient
    });
  }

  private validateNotExceedingClientRate(control: AbstractControl): ValidationErrors | null {
    if (this.rateChangeForm?.controls.passToClient.value) {
      return null;
    }
    const raw = control.value;
    if (raw === null || raw === undefined || raw === '') {
      return null;
    }
    const numeric = Number(raw);
    const clientRate = Number(this.data?.currentClientRate ?? 0);
    return Number.isFinite(numeric) && numeric > clientRate ? { exceedsClientRate: true } : null;
  }

  private roundRate(value: number): number {
    return Number(value.toFixed(6));
  }
}
