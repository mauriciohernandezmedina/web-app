/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { ChangeDetectionStrategy, Component, Input, OnInit } from '@angular/core';
import { Currency } from '../models/general.model';
import { UntypedFormControl } from '@angular/forms';
import { CurrencyPipe } from '@angular/common';
import { MatHint } from '@angular/material/form-field';
import { FormatAmountDirective } from '../../directives/format-amount.directive';
import { STANDALONE_SHARED_IMPORTS } from 'app/standalone-shared.module';
import { amountValueValidator } from '../validators/amount-value.validator';

@Component({
  selector: 'mifosx-input-amount',
  templateUrl: './input-amount.component.html',
  styleUrls: ['./input-amount.component.scss'],
  imports: [
    ...STANDALONE_SHARED_IMPORTS,
    FormatAmountDirective,
    MatHint,
    CurrencyPipe
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class InputAmountComponent implements OnInit {
  @Input() isRequired = false;
  @Input() currency: Currency;
  @Input() inputLabel: string;
  @Input() inputFormControl: UntypedFormControl;
  @Input() minVal: number;
  @Input() maxVal: number;

  displayHint = false;

  constructor() {}

  ngOnInit(): void {
    this.inputFormControl.addValidators(amountValueValidator());
    this.inputFormControl.updateValueAndValidity({ emitEvent: false });
  }

  numberOnly(event: KeyboardEvent): boolean {
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return true;
    }
    const key = event.key;
    if (
      key === 'Backspace' ||
      key === 'Delete' ||
      key === 'Tab' ||
      key === 'Enter' ||
      key === 'ArrowLeft' ||
      key === 'ArrowRight' ||
      key === 'Home' ||
      key === 'End'
    ) {
      return true;
    }
    if (key === '.') {
      const target = event.target as HTMLInputElement | null;
      const rawValue = target ? target.value : String(this.inputFormControl.value ?? '');
      const start = target?.selectionStart ?? rawValue.length;
      const end = target?.selectionEnd ?? rawValue.length;
      const remaining = rawValue.slice(0, start) + rawValue.slice(end);
      return !remaining.includes('.');
    }
    return /^[0-9]$/.test(key);
  }
}
