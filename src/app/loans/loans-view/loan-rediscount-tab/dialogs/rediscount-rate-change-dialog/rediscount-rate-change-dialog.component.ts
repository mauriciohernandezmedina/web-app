/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { CdkScrollable } from '@angular/cdk/scrolling';
import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, inject } from '@angular/core';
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
import { RediscountRateChangeMode } from 'app/loans/models/loan-rediscount.model';
import { SettingsService } from 'app/settings/settings.service';
import { STANDALONE_SHARED_IMPORTS } from 'app/standalone-shared.module';

export interface RediscountRateChangeDialogData {
  currentFundingRate: number;
  currentClientRate: number;
  currentMargin: number;
}

export interface RediscountRateChangeDialogPayload {
  effectiveFromDate: Date;
  newFundingAnnualRate?: number;
  passToClient?: boolean;
  newClientAnnualRate?: number;
}

export interface RediscountRateChangeDialogResult {
  confirm: boolean;
  mode: RediscountRateChangeMode;
  payload: RediscountRateChangeDialogPayload;
  effectiveFromDate: Date;
  newFundingAnnualRate?: number;
  passToClient?: boolean;
  newClientAnnualRate?: number;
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
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly dialogRef =
    inject<MatDialogRef<RediscountRateChangeDialogComponent, RediscountRateChangeDialogResult>>(MatDialogRef);
  readonly data = inject<RediscountRateChangeDialogData>(MAT_DIALOG_DATA);
  private readonly settingsService = inject(SettingsService);

  readonly maxDate = this.settingsService.maxFutureDate;

  readonly rateChangeForm = new FormGroup({
    mode: new FormControl<RediscountRateChangeMode>('FUNDING_RATE', { nonNullable: true }),
    effectiveFromDate: new FormControl<Date | null>(this.settingsService.businessDate ?? new Date(), [
      Validators.required
    ]),
    newFundingAnnualRate: new FormControl<number | null>(this.data?.currentFundingRate ?? null),
    passToClient: new FormControl<boolean>(false, { nonNullable: true }),
    newClientAnnualRate: new FormControl<number | null>(this.data?.currentClientRate ?? null),
    newIntermediationMargin: new FormControl<number | null>(this.data?.currentMargin ?? null)
  });

  constructor() {
    this.applyModeValidators(this.rateChangeForm.controls.mode.value);

    this.rateChangeForm.controls.mode.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((mode) => {
      this.applyModeValidators(mode);
      this.cdr.markForCheck();
    });

    this.rateChangeForm.controls.passToClient.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.rateChangeForm.controls.newFundingAnnualRate.updateValueAndValidity();
    });

    this.rateChangeForm.controls.newClientAnnualRate.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((raw) => {
        if (!this.isClientRateMode) {
          return;
        }
        const marginCtrl = this.rateChangeForm.controls.newIntermediationMargin;
        if (raw === null || raw === undefined || String(raw).trim() === '' || !Number.isFinite(Number(raw))) {
          marginCtrl.setValue(null, { emitEvent: false });
          marginCtrl.updateValueAndValidity({ emitEvent: false });
          return;
        }
        const currentFundingRate = Number(this.data?.currentFundingRate ?? 0);
        marginCtrl.setValue(this.roundRate(Number(raw) - currentFundingRate), { emitEvent: false });
        marginCtrl.updateValueAndValidity({ emitEvent: false });
      });

    this.rateChangeForm.controls.newIntermediationMargin.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((raw) => {
        if (!this.isClientRateMode) {
          return;
        }
        const clientRateCtrl = this.rateChangeForm.controls.newClientAnnualRate;
        if (raw === null || raw === undefined || String(raw).trim() === '' || !Number.isFinite(Number(raw))) {
          clientRateCtrl.setValue(null, { emitEvent: false });
          clientRateCtrl.updateValueAndValidity({ emitEvent: false });
          return;
        }
        const currentFundingRate = Number(this.data?.currentFundingRate ?? 0);
        clientRateCtrl.setValue(this.roundRate(currentFundingRate + Number(raw)), { emitEvent: false });
        clientRateCtrl.updateValueAndValidity({ emitEvent: false });
      });
  }

  get rateChangeMode(): RediscountRateChangeMode {
    return this.rateChangeForm.controls.mode.value;
  }

  get isClientRateMode(): boolean {
    return this.rateChangeMode === 'CLIENT_RATE';
  }

  get projectedFundingRate(): number {
    const currentFundingRate = Number(this.data?.currentFundingRate ?? 0);
    if (this.isClientRateMode) {
      return this.roundRate(currentFundingRate);
    }
    const rawRate = this.rateChangeForm.controls.newFundingAnnualRate.value;
    if (rawRate === null || rawRate === undefined || Number(rawRate) <= 0) {
      return this.roundRate(currentFundingRate);
    }
    return this.roundRate(Number(rawRate));
  }

  get projectedClientRate(): number {
    const currentClientRate = Number(this.data?.currentClientRate ?? 0);
    if (this.isClientRateMode) {
      const rawClientRate = this.rateChangeForm.controls.newClientAnnualRate.value;
      if (rawClientRate === null || rawClientRate === undefined || Number(rawClientRate) <= 0) {
        return this.roundRate(currentClientRate);
      }
      return this.roundRate(Number(rawClientRate));
    }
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
    const currentFundingRate = Number(this.data?.currentFundingRate ?? 0);
    const currentClientRate = Number(this.data?.currentClientRate ?? 0);
    const currentMargin = Number(this.data?.currentMargin ?? 0);
    if (this.isClientRateMode) {
      const rawClientRate = this.rateChangeForm.controls.newClientAnnualRate.value;
      if (rawClientRate === null || rawClientRate === undefined || !Number.isFinite(Number(rawClientRate))) {
        return this.roundRate(currentMargin);
      }
      return this.roundRate(Number(rawClientRate) - currentFundingRate);
    }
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
    const effectiveFromDate = raw.effectiveFromDate!;

    if (raw.mode === 'CLIENT_RATE') {
      const newClientAnnualRate = Number(raw.newClientAnnualRate);
      this.dialogRef.close({
        confirm: true,
        mode: 'CLIENT_RATE',
        payload: {
          effectiveFromDate,
          newClientAnnualRate
        },
        effectiveFromDate,
        newClientAnnualRate
      });
      return;
    }

    const newFundingAnnualRate = Number(raw.newFundingAnnualRate);
    const passToClient = raw.passToClient;
    this.dialogRef.close({
      confirm: true,
      mode: 'FUNDING_RATE',
      payload: {
        effectiveFromDate,
        newFundingAnnualRate,
        passToClient
      },
      effectiveFromDate,
      newFundingAnnualRate,
      passToClient
    });
  }

  private applyModeValidators(mode: RediscountRateChangeMode): void {
    const fundingCtrl = this.rateChangeForm.controls.newFundingAnnualRate;
    const clientCtrl = this.rateChangeForm.controls.newClientAnnualRate;
    const marginCtrl = this.rateChangeForm.controls.newIntermediationMargin;

    if (mode === 'CLIENT_RATE') {
      fundingCtrl.clearValidators();
      clientCtrl.setValidators([
        Validators.required,
        Validators.min(0.0001),
        (control: AbstractControl): ValidationErrors | null => this.validateClientRateFloor(control),
        (control: AbstractControl): ValidationErrors | null => this.validateClientRateChanged(control)
      ]);
      marginCtrl.setValidators([
        Validators.required,
        Validators.min(0)
      ]);
    } else {
      fundingCtrl.setValidators([
        Validators.required,
        Validators.min(0.0001),
        (control: AbstractControl): ValidationErrors | null => this.validateNotExceedingClientRate(control)
      ]);
      clientCtrl.clearValidators();
      marginCtrl.clearValidators();
    }

    fundingCtrl.updateValueAndValidity({ emitEvent: false });
    clientCtrl.updateValueAndValidity({ emitEvent: false });
    marginCtrl.updateValueAndValidity({ emitEvent: false });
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

  private validateClientRateFloor(control: AbstractControl): ValidationErrors | null {
    const raw = control.value;
    if (raw === null || raw === undefined || raw === '') {
      return null;
    }
    const numeric = Number(raw);
    const fundingRate = Number(this.data?.currentFundingRate ?? 0);
    return Number.isFinite(numeric) && this.roundRate(numeric) < this.roundRate(fundingRate)
      ? { belowFundingRate: true }
      : null;
  }

  private validateClientRateChanged(control: AbstractControl): ValidationErrors | null {
    const raw = control.value;
    if (raw === null || raw === undefined || raw === '') {
      return null;
    }
    const numeric = Number(raw);
    const clientRate = Number(this.data?.currentClientRate ?? 0);
    return Number.isFinite(numeric) && Math.abs(this.roundRate(numeric) - this.roundRate(clientRate)) < 0.000001
      ? { clientRateUnchanged: true }
      : null;
  }

  private roundRate(value: number): number {
    return Number(value.toFixed(6));
  }
}
