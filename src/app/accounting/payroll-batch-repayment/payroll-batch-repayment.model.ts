/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

export type PayrollPortfolioType = 'ALL' | 'OWN' | 'REDISCOUNTED';

export interface PayrollDueInstallmentItem {
  installmentId: number;
  loanId: number;
  loanAccountNo: string;
  clientId: number;
  clientName: string;
  clientExternalId?: string | null;
  clientTypeId?: number | null;
  clientTypeName?: string | null;
  officeId: number;
  officeName: string;
  productId: number;
  productName: string;
  rediscounted: boolean;
  currencyCode: string;
  installmentNumber: number;
  dueDate: number[] | string;
  principalOutstanding: number;
  interestOutstanding: number;
  feesOutstanding: number;
  penaltyOutstanding: number;
  totalOutstanding: number;
  overdue: boolean;
}

export interface PayrollDueInstallmentRow extends PayrollDueInstallmentItem {
  chargesOutstanding: number;
  amountToPay: number | null;
  amountToPayRaw: string;
}

export interface PayrollDueInstallmentsQuery {
  officeId?: number | null;
  clientTypeId?: number | null;
  productId?: number | null;
  portfolioType?: PayrollPortfolioType | null;
  fromDate?: string | null;
  toDate?: string | null;
  dateFormat?: string | null;
  locale?: string | null;
}

export interface PayrollBatchRepaymentRequestItem {
  loanId: number;
  installmentId?: number;
  amount: number;
}

export interface PayrollBatchRepaymentRequest {
  transactionDate: string;
  paymentTypeId: number;
  receiptNumber?: string;
  note?: string;
  dateFormat: string;
  locale: string;
  items: PayrollBatchRepaymentRequestItem[];
}

export interface PayrollBatchRepaymentItemResult {
  loanId: number;
  loanAccountNo: string;
  clientName: string;
  transactionId: number;
  amount: number;
}

export interface PayrollBatchRepaymentResult {
  transactionDate: number[] | string;
  paymentTypeId: number;
  receiptNumber?: string | null;
  installmentsSelected: number;
  loansProcessed: number;
  totalAmount: number;
  transactions: PayrollBatchRepaymentItemResult[];
}
