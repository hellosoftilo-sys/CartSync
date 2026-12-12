"use client";

import React from "react";
import { siteConfig } from "../../config/site.config";
import {
  formatCategoryLabel,
  getShiftBranchCode,
  getShiftBranchName,
  getShiftClosedByName,
  getShiftCountedCash,
  getShiftDiscrepancy,
  getShiftExpectedCash,
  getShiftExpenses,
  getShiftOpenedByName,
  getShiftPettyCashTotal,
} from "../../lib/cash-shift-utils";
import { formatBdt } from "../../lib/formatters";
import type { ICashShift } from "../../services/cash-shifts.service";
import { PrintPortal } from "../shared/PrintPortal";

export interface ShiftZReportPrintProps {
  shift: ICashShift | null;
}

export function ShiftZReportPrint({ shift }: ShiftZReportPrintProps) {
  if (!shift) return null;

  const branchName = getShiftBranchName(shift);
  const branchCode = getShiftBranchCode(shift);
  const branchAddress = shift.branchAddress ?? shift.branch?.address;
  const branchPhone = shift.branchPhone ?? shift.branch?.phone;
  const openedBy = getShiftOpenedByName(shift);
  const closedBy = getShiftClosedByName(shift);
  const expenses = getShiftExpenses(shift);
  const expectedCash = getShiftExpectedCash(shift);
  const countedCash = getShiftCountedCash(shift);
  const pettyCashTotal = getShiftPettyCashTotal(shift);
  const discrepancy = getShiftDiscrepancy(shift);

  const digitalTotal =
    Number(shift.bkashSales ?? 0) +
    Number(shift.nagadSales ?? 0) +
    Number(shift.cardSales ?? 0);

  return (
    <PrintPortal>
      <div className="mx-auto w-[80mm] bg-white p-3 font-mono text-[11px] leading-relaxed text-black">
        {/* Header */}
        <div className="border-b border-dashed border-black pb-2 text-center">
          <p className="text-sm font-bold uppercase tracking-wide">
            {siteConfig.appName}
          </p>
          <p className="font-semibold">
            {branchName}
            {branchCode ? ` (${branchCode})` : ""}
          </p>
          {branchAddress && <p className="text-[10px]">{branchAddress}</p>}
          {branchPhone && <p className="text-[10px]">Tel: {branchPhone}</p>}
          <p className="mt-1 border-t border-dotted border-black pt-1 text-xs font-bold uppercase tracking-wider">
            SHIFT Z-REPORT
          </p>
        </div>

        {/* Shift Metadata */}
        <div className="space-y-0.5 border-b border-dashed border-black py-2 text-[10px]">
          <div className="flex justify-between">
            <span>Shift ID:</span>
            <span className="font-bold">#{shift.id.slice(-8).toUpperCase()}</span>
          </div>
          <div className="flex justify-between">
            <span>Status:</span>
            <span className="font-bold">{shift.status}</span>
          </div>
          <div className="flex justify-between">
            <span>Opened:</span>
            <span>{new Date(shift.openedAt).toLocaleString()}</span>
          </div>
          {shift.closedAt && (
            <div className="flex justify-between">
              <span>Closed:</span>
              <span>{new Date(shift.closedAt).toLocaleString()}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span>Opened By:</span>
            <span>{openedBy}</span>
          </div>
          {closedBy && (
            <div className="flex justify-between">
              <span>Closed By:</span>
              <span>{closedBy}</span>
            </div>
          )}
        </div>

        {/* Cash Drawer Reconciliation */}
        <div className="space-y-1 border-b border-dashed border-black py-2 text-[10px]">
          <p className="font-bold uppercase">Cash Drawer Summary</p>
          <div className="flex justify-between">
            <span>Opening Cash:</span>
            <span>{formatBdt(shift.openingCash)}</span>
          </div>
          <div className="flex justify-between">
            <span>+ Cash Sales:</span>
            <span>{formatBdt(shift.cashSales)}</span>
          </div>
          <div className="flex justify-between">
            <span>+ Due Collections:</span>
            <span>{formatBdt(shift.cashDueCollections)}</span>
          </div>
          <div className="flex justify-between">
            <span>- Cash Refunds:</span>
            <span>-{formatBdt(shift.cashRefunds)}</span>
          </div>
          <div className="flex justify-between">
            <span>- Petty Cash (Drawer):</span>
            <span>-{formatBdt(pettyCashTotal)}</span>
          </div>
          <div className="flex justify-between border-t border-black pt-1 font-bold">
            <span>EXPECTED CASH:</span>
            <span>{formatBdt(expectedCash)}</span>
          </div>
          {countedCash !== null && (
            <div className="flex justify-between font-bold">
              <span>COUNTED CASH:</span>
              <span>{formatBdt(countedCash)}</span>
            </div>
          )}
          {discrepancy !== null && (
            <div className="flex justify-between border-t border-dotted border-black pt-1 font-bold">
              <span>DISCREPANCY:</span>
              <span>
                {discrepancy === 0
                  ? `${formatBdt(0)} (BALANCED)`
                  : discrepancy > 0
                    ? `+${formatBdt(discrepancy)} (OVERAGE)`
                    : `-${formatBdt(Math.abs(discrepancy))} (SHORTAGE)`}
              </span>
            </div>
          )}
        </div>

        {/* Digital Sales */}
        <div className="space-y-0.5 border-b border-dashed border-black py-2 text-[10px]">
          <p className="font-bold uppercase">Digital Collections</p>
          <div className="flex justify-between">
            <span>bKash Sales:</span>
            <span>{formatBdt(shift.bkashSales)}</span>
          </div>
          <div className="flex justify-between">
            <span>Nagad Sales:</span>
            <span>{formatBdt(shift.nagadSales)}</span>
          </div>
          <div className="flex justify-between">
            <span>Card Sales:</span>
            <span>{formatBdt(shift.cardSales)}</span>
          </div>
          <div className="flex justify-between border-t border-dotted border-black pt-0.5 font-bold">
            <span>Total Digital:</span>
            <span>{formatBdt(digitalTotal)}</span>
          </div>
        </div>

        {/* Petty Cash Expenses Itemized */}
        <div className="space-y-1 border-b border-dashed border-black py-2 text-[10px]">
          <p className="font-bold uppercase">
            Petty Cash Expenses ({expenses.length})
          </p>
          {expenses.length === 0 ? (
            <p className="text-[9px] italic">No petty cash expenses recorded.</p>
          ) : (
            <div className="space-y-1">
              {expenses.map((exp, idx) => (
                <div key={exp.id ?? idx} className="border-b border-dotted border-black/40 pb-0.5 last:border-b-0">
                  <div className="flex justify-between font-semibold">
                    <span>{formatCategoryLabel(exp.category)}</span>
                    <span>{formatBdt(exp.amount)}</span>
                  </div>
                  <div className="flex justify-between text-[9px]">
                    <span className="truncate pr-2">{exp.description}</span>
                    {exp.paymentSource && (
                      <span className="shrink-0">
                        [{exp.paymentSource === "CASH_DRAWER" ? "Drawer" : exp.paymentSource}]
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Closing Note */}
        {shift.closingNote && (
          <div className="border-b border-dashed border-black py-2 text-[10px]">
            <p className="font-bold uppercase">Closing Note:</p>
            <p className="whitespace-pre-wrap text-[9px]">{shift.closingNote}</p>
          </div>
        )}

        {/* Signatures */}
        <div className="space-y-5 pt-4 text-[10px]">
          <div className="flex justify-between gap-4 pt-3">
            <div className="flex-1 border-t border-black pt-1 text-center">
              Cashier Sign
            </div>
            <div className="flex-1 border-t border-black pt-1 text-center">
              Owner / Manager
            </div>
          </div>
          <p className="text-center text-[9px]">
            Printed: {new Date().toLocaleString()}
          </p>
        </div>
      </div>
    </PrintPortal>
  );
}
