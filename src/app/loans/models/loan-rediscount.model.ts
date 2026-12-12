/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

export type RediscountObligationStatus = 100 | 300 | 600 | 700;

export type RediscountActivationMode = 'SIMULTANEOUS' | 'POST_DISBURSEMENT';

export type RediscountPrepayRecalculationStrategy = 'SYNC_CLIENT_SCHEDULE' | 'REDUCE_TERM' | 'REDUCE_INSTALLMENT';

export type RediscountRateChangeMode = 'FUNDING_RATE' | 'CLIENT_RATE';

export interface LoanRediscountInstallment {
  id: number;
  obligationId: number;
  installmentNumber: number;
  fromDate: number[];
  dueDate: number[];
  principalAmount: number;
  principalCompleted: number;
  principalOutstanding: number;
  interestCharged: number;
  interestCompleted: number;
  interestOutstanding: number;
  totalDue: number;
  totalOutstanding: number;
  fundingAnnualRate: number;
  obligationsMet: boolean;
  obligationsMetOnDate?: number[] | null;
}

export interface LoanRediscountTransaction {
  id: number;
  obligationId: number;
  transactionType: number;
  transactionTypeCode: string;
  transactionDate: number[];
  amount: number;
  principalPortion: number;
  interestPortion: number;
  outstandingBalance: number;
  paymentTypeId?: number | null;
  paymentTypeName?: string | null;
  journalTransactionId?: string | null;
  batchReference?: string | null;
  recalculationStrategy?: string | null;
  reversed: boolean;
  note?: string | null;
  createdOnUtc?: string | null;
}

export interface LoanRediscountRateHistory {
  id: number;
  loanId: number;
  effectiveFromDate: number[];
  fundingAnnualRate: number;
  clientAnnualRate: number;
  margin: number;
  passToClient: boolean;
  createdBy?: number | null;
  createdOnUtc?: string | null;
}

export interface LoanRediscountObligationData {
  loanId: number;
  loanAccountNo: string;
  loanProductId: number;
  loanProductName: string;
  currencyCode: string;
  isRediscounted: boolean;
  obligationExists: boolean;
  obligationId?: number | null;
  fundId?: number | null;
  fundName?: string | null;
  status?: RediscountObligationStatus | null;
  statusCode?: string | null;
  activationMode?: RediscountActivationMode | null;
  activatedOnDate?: number[] | null;
  principalAmount?: number | null;
  principalPaid?: number | null;
  principalOutstanding?: number | null;
  interestCharged?: number | null;
  interestPaid?: number | null;
  interestOutstanding?: number | null;
  currentFundingRate?: number | null;
  currentClientRate?: number | null;
  currentMargin?: number | null;
  activationJournalTxId?: string | null;
  installments: LoanRediscountInstallment[];
  transactions: LoanRediscountTransaction[];
  rateHistory: LoanRediscountRateHistory[];
  paymentTypeOptions: any[];
}

export interface RediscountDueInstallmentItem {
  installmentId: number;
  obligationId: number;
  loanId: number;
  loanAccountNo: string;
  productId: number;
  productName: string;
  fundId: number;
  fundName: string;
  clientId: number;
  clientName: string;
  currencyCode: string;
  installmentNumber: number;
  fromDate: number[];
  dueDate: number[];
  principalAmount: number;
  principalCompleted: number;
  principalOutstanding: number;
  interestCharged: number;
  interestCompleted: number;
  interestOutstanding: number;
  totalOutstanding: number;
  fundingAnnualRate: number;
  overdue: boolean;
}

export interface RediscountBatchPayRequest {
  installmentIds: number[];
  transactionDate: string;
  paymentTypeId?: number | null;
  referenceNumber?: string | null;
  note?: string | null;
  dateFormat?: string;
  locale?: string;
}

export interface RediscountBatchPayResult {
  batchReference: string;
  transactionDate: number[];
  obligationsCount: number;
  installmentsCount: number;
  totalPrincipalPaid: number;
  totalInterestPaid: number;
  totalAmountPaid: number;
  transactionIds: number[];
  journalTransactionIds: string[];
}

export interface RediscountRateChangeRequest {
  fundId?: number | null;
  productId?: number | null;
  loanIds?: number[];
  effectiveFromDate: string;
  newFundingAnnualRate: number;
  passToClient: boolean;
  dateFormat?: string;
  locale?: string;
}

export interface RediscountRateChangePreviewItem {
  obligationId: number;
  loanId: number;
  loanAccountNo: string;
  productId: number;
  productName: string;
  fundId: number;
  fundName: string;
  clientName: string;
  currentFundingRate: number;
  currentClientRate: number;
  projectedFundingRate: number;
  projectedClientRate: number;
  passToClient: boolean;
  effectiveFromInstallmentNumber: number;
  effectiveFromDate: number[];
  affectedInstallmentsCount: number;
  eligible: boolean;
  ineligibleReason?: string | null;
}

export interface RediscountBatchRateChangeResult {
  effectiveFromDate: number[];
  newFundingAnnualRate: number;
  passToClient: boolean;
  matchedCount: number;
  updatedCount: number;
  skippedCount: number;
  updatedLoanIds: number[];
}

export interface RediscountClientRateChangeRequest {
  effectiveFromDate: string;
  newClientAnnualRate: number;
  dateFormat?: string;
  locale?: string;
}

export interface RediscountBatchClientRateChangeRequest {
  fundId?: number | null;
  productId?: number | null;
  clientTypeId?: number | null;
  loanIds?: number[];
  effectiveFromDate: string;
  newClientAnnualRate: number;
  dateFormat?: string;
  locale?: string;
}

export interface RediscountBatchClientRateChangeResult {
  effectiveFromDate: number[];
  newClientAnnualRate: number;
  passToClient: boolean;
  matchedCount: number;
  updatedCount: number;
  skippedCount: number;
  updatedLoanIds: number[];
}
