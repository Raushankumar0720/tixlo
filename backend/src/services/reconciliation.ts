import ExcelJS from 'exceljs';
import { prisma } from '../lib/prisma';
import { logger } from '../config/logger';
import { AppError } from '../middleware/errorHandler';

export type ReconciliationClass =
  | 'matched'
  | 'unmatched_payment'
  | 'unmatched_booking'
  | 'amount_mismatch'
  | 'pending'
  | 'refund_requested'
  | 'free_confirmed'
  | 'cancelled';

export interface ReconciliationRow {
  bookingId: string;
  buyerName: string;
  buyerContact: string;
  ticketTypeId: string;
  ticketTypeName: string;
  unitPrice: number;
  quantity: number;
  bookingStatus: string;
  expectedAmount: number;
  paymentId: string | null;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
  paymentStatus: string | null;
  paidAmount: number | null;
  reconciled: boolean;
  settledAt: Date | null;
  checkedIn: boolean;
  gateLabel: string | null;
  scannedAt: Date | null;
  refundReason: string | null;
  createdAt: Date;
  classification: ReconciliationClass;
  reason: string;
}

function formatIst(date: Date | null | undefined): string {
  if (!date) return '—';
  return new Date(date).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export function classifyRow(row: {
  bookingStatus: string;
  expectedAmount: number;
  paymentStatus: string | null;
  paidAmount: number | null;
}): { classification: ReconciliationClass; reason: string } {
  const { bookingStatus, expectedAmount, paymentStatus, paidAmount } = row;

  if (paidAmount !== null && Math.abs(paidAmount - expectedAmount) > 0.01) {
    const diff = (paidAmount - expectedAmount).toFixed(2);
    const kind = paidAmount < expectedAmount ? 'Underpaid' : 'Overpaid';
    return {
      classification: 'amount_mismatch',
      reason: `${kind} by ₹${Math.abs(Number(diff)).toFixed(2)} (expected ₹${expectedAmount.toFixed(2)}, paid ₹${paidAmount.toFixed(2)})`,
    };
  }

  if (paymentStatus === 'captured' && bookingStatus !== 'confirmed') {
    return {
      classification: 'unmatched_payment',
      reason: `Payment captured but booking status is '${bookingStatus}'`,
    };
  }

  if (bookingStatus === 'confirmed' && expectedAmount === 0) {
    return { classification: 'free_confirmed', reason: 'Free ticket confirmed' };
  }

  if (bookingStatus === 'confirmed' && paymentStatus !== 'captured') {
    return {
      classification: 'unmatched_booking',
      reason: paymentStatus
        ? `Booking confirmed but payment status is '${paymentStatus}'`
        : 'Booking confirmed with no payment record',
    };
  }

  if (bookingStatus === 'confirmed' && paymentStatus === 'captured') {
    return { classification: 'matched', reason: 'Order ID and amount matched' };
  }

  if (bookingStatus === 'pending') {
    return { classification: 'pending', reason: 'Awaiting payment confirmation' };
  }

  if (bookingStatus === 'refund_requested') {
    return { classification: 'refund_requested', reason: 'Refund requested by attendee — awaiting organiser approval' };
  }

  if (bookingStatus === 'refunded') {
    return { classification: 'cancelled', reason: 'Refunded' };
  }

  return { classification: 'cancelled', reason: `Booking ${bookingStatus}` };
}

export async function getEventReconciliation(eventId: string, orgId: string) {
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    include: {
      org: { select: { name: true } },
      ticketTypes: true,
    },
  });
  if (!event || event.orgId !== orgId) {
    throw new AppError(404, 'Event not found');
  }

  const startedAt = Date.now();

  // Single SQL query with CASE classification + first synced gate check-in
  const rawRows = await prisma.$queryRaw<
    Array<{
      booking_id: string;
      buyer_name: string;
      buyer_contact: string;
      ticket_type_id: string;
      ticket_type_name: string;
      unit_price: string;
      quantity: number;
      booking_status: string;
      expected_amount: string;
      payment_id: string | null;
      razorpay_order_id: string | null;
      razorpay_payment_id: string | null;
      payment_status: string | null;
      paid_amount: string | null;
      reconciled: boolean | null;
      settled_at: Date | null;
      scanned_at: Date | null;
      gate_label: string | null;
      refund_reason: string | null;
      created_at: Date;
      classification: ReconciliationClass;
    }>
  >`
    SELECT
      b.id AS booking_id,
      b.buyer_name,
      b.buyer_contact,
      tt.id AS ticket_type_id,
      tt.name AS ticket_type_name,
      tt.price::text AS unit_price,
      b.quantity,
      b.status::text AS booking_status,
      b.amount::text AS expected_amount,
      p.id AS payment_id,
      p.razorpay_order_id,
      p.razorpay_payment_id,
      p.status::text AS payment_status,
      p.amount::text AS paid_amount,
      p.reconciled,
      p.settled_at,
      c.scanned_at,
      c.gate_label,
      b.refund_reason,
      b.created_at,
      CASE
        WHEN p.id IS NOT NULL AND p.amount <> b.amount THEN 'amount_mismatch'
        WHEN p.status = 'captured' AND b.status <> 'confirmed' THEN 'unmatched_payment'
        WHEN b.status = 'confirmed' AND b.amount = 0 THEN 'free_confirmed'
        WHEN b.status = 'confirmed' AND (p.id IS NULL OR p.status <> 'captured') THEN 'unmatched_booking'
        WHEN b.status = 'confirmed' AND p.status = 'captured' THEN 'matched'
        WHEN b.status = 'pending' THEN 'pending'
        WHEN b.status = 'refund_requested' THEN 'refund_requested'
        ELSE 'cancelled'
      END AS classification
    FROM bookings b
    INNER JOIN ticket_types tt ON tt.id = b.ticket_type_id
    LEFT JOIN payments p ON p.booking_id = b.id
    LEFT JOIN LATERAL (
      SELECT scanned_at, gate_label
      FROM checkins
      WHERE booking_id = b.id AND sync_status = 'synced'
      ORDER BY scanned_at ASC
      LIMIT 1
    ) c ON true
    WHERE tt.event_id = ${eventId}
    ORDER BY b.created_at DESC
  `;

  const durationMs = Date.now() - startedAt;
  logger.info({ eventId, rowCount: rawRows.length, durationMs }, 'Reconciliation SQL query executed');

  // Idempotently mark matched payments as reconciled=true
  const matchedPaymentIds = rawRows
    .filter((r) => r.classification === 'matched' && r.payment_id && !r.reconciled)
    .map((r) => r.payment_id as string);

  if (matchedPaymentIds.length > 0) {
    await prisma.payment.updateMany({
      where: { id: { in: matchedPaymentIds }, reconciled: false },
      data: { reconciled: true },
    });
  }

  const rows: ReconciliationRow[] = rawRows.map((r) => {
    const expectedAmount = Number(r.expected_amount);
    const unitPrice = Number(r.unit_price);
    const quantity = r.quantity ?? 1;
    const paidAmount = r.paid_amount !== null ? Number(r.paid_amount) : null;
    const { classification, reason } = classifyRow({
      bookingStatus: r.booking_status,
      expectedAmount,
      paymentStatus: r.payment_status,
      paidAmount,
    });

    return {
      bookingId: r.booking_id,
      buyerName: r.buyer_name,
      buyerContact: r.buyer_contact,
      ticketTypeId: r.ticket_type_id,
      ticketTypeName: r.ticket_type_name,
      unitPrice,
      quantity,
      bookingStatus: r.booking_status,
      expectedAmount,
      paymentId: r.payment_id,
      razorpayOrderId: r.razorpay_order_id,
      razorpayPaymentId: r.razorpay_payment_id,
      paymentStatus: r.payment_status,
      paidAmount,
      reconciled: classification === 'matched' ? true : Boolean(r.reconciled),
      settledAt: r.settled_at,
      checkedIn: Boolean(r.scanned_at),
      gateLabel: r.gate_label,
      scannedAt: r.scanned_at,
      refundReason: r.refund_reason,
      createdAt: r.created_at,
      classification,
      reason,
    };
  });

  const flaggedRows = rows.filter((r) =>
    ['unmatched_payment', 'unmatched_booking', 'amount_mismatch'].includes(r.classification),
  );

  const refundedRows = rows.filter((r) => r.bookingStatus === 'refunded');
  const refundRequestRows = rows.filter((r) => r.bookingStatus === 'refund_requested');

  const summary = {
    totalRows: rows.length,
    matched: rows.filter((r) => r.classification === 'matched' || r.classification === 'free_confirmed').length,
    unmatched_payment: rows.filter((r) => r.classification === 'unmatched_payment').length,
    unmatched_booking: rows.filter((r) => r.classification === 'unmatched_booking').length,
    amount_mismatch: rows.filter((r) => r.classification === 'amount_mismatch').length,
    pending: rows.filter((r) => r.classification === 'pending').length,
    refundRequests: refundRequestRows.length,
    refunded: refundedRows.length,
    refundedAmount: refundedRows.reduce((sum, r) => sum + r.expectedAmount, 0),
    checkedIn: rows.filter((r) => r.checkedIn).length,
    expectedRevenue: rows
      .filter((r) => r.bookingStatus === 'confirmed')
      .reduce((sum, r) => sum + r.expectedAmount, 0),
    receivedRevenue: rows
      .filter((r) => r.paymentStatus === 'captured')
      .reduce((sum, r) => sum + (r.paidAmount ?? 0), 0),
    settledRevenue: rows
      .filter((r) => r.paymentStatus === 'captured' && r.settledAt !== null)
      .reduce((sum, r) => sum + (r.paidAmount ?? 0), 0),
  };

  const ticketTypesWithRemaining = event.ticketTypes.map((tt) => {
    const reserved = rows
      .filter((r) => r.ticketTypeId === tt.id && ['pending', 'confirmed', 'refund_requested'].includes(r.bookingStatus))
      .reduce((sum, r) => sum + r.quantity, 0);
    return {
      ...tt,
      reserved,
      remaining: Math.max(0, tt.quantityCap - reserved),
    };
  });

  return {
    event: { ...event, ticketTypes: ticketTypesWithRemaining },
    summary,
    rows,
    flaggedRows,
    refundedRows,
    refundRequestRows,
  };
}

function styleHeaderRow(row: ExcelJS.Row) {
  row.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFAFAF7' } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF141412' },
    };
    cell.alignment = { vertical: 'middle' };
  });
  row.height = 24;
}

export async function buildReconciliationWorkbook(eventId: string, orgId: string) {
  const data = await getEventReconciliation(eventId, orgId);
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Tixlo';
  workbook.created = new Date();

  // Sheet 1: Summary + Ticket Tier Breakdown
  const summarySheet = workbook.addWorksheet('Summary');
  summarySheet.columns = [
    { header: 'Metric', key: 'col1', width: 30 },
    { header: 'Value', key: 'col2', width: 32 },
    { header: '', key: 'col3', width: 16 },
    { header: '', key: 'col4', width: 14 },
    { header: '', key: 'col5', width: 14 },
    { header: '', key: 'col6', width: 14 },
    { header: '', key: 'col7', width: 14 },
    { header: '', key: 'col8', width: 18 },
  ];
  styleHeaderRow(summarySheet.getRow(1));

  summarySheet.addRows([
    { col1: 'Organization', col2: data.event.org?.name ?? '—' },
    { col1: 'Event Title', col2: data.event.title },
    { col1: 'Event Date (IST)', col2: formatIst(data.event.eventDate) },
    { col1: 'Venue', col2: data.event.venue },
    { col1: 'Public Slug', col2: `/e/${data.event.slug}` },
    { col1: 'Report Generated (IST)', col2: formatIst(new Date()) },
    { col1: 'Total Bookings', col2: data.summary.totalRows },
    { col1: 'Matched / Confirmed', col2: data.summary.matched },
    { col1: 'Checked In at Gate', col2: data.summary.checkedIn },
    { col1: 'Pending Payment', col2: data.summary.pending },
    { col1: 'Refunded', col2: data.summary.refunded },
    { col1: 'Unmatched Payments', col2: data.summary.unmatched_payment },
    { col1: 'Unmatched Bookings', col2: data.summary.unmatched_booking },
    { col1: 'Amount Mismatches', col2: data.summary.amount_mismatch },
    { col1: 'Expected Revenue (INR)', col2: data.summary.expectedRevenue },
    { col1: 'Received Revenue (INR)', col2: data.summary.receivedRevenue },
    { col1: 'Settled to Bank (INR)', col2: data.summary.settledRevenue },
  ]);

  // Tier breakdown section on Sheet 1
  summarySheet.addRow({});
  const tierHeader = summarySheet.addRow({
    col1: 'Ticket Tier',
    col2: 'Unit Price (INR)',
    col3: 'Capacity Cap',
    col4: 'Confirmed',
    col5: 'Pending',
    col6: 'Refunded',
    col7: 'Checked In',
    col8: 'Revenue (INR)',
  });
  styleHeaderRow(tierHeader);

  for (const tt of data.event.ticketTypes) {
    const tierRows = data.rows.filter((r) => r.ticketTypeId === tt.id);
    const confirmedQty = tierRows
      .filter((r) => r.bookingStatus === 'confirmed')
      .reduce((sum, r) => sum + r.quantity, 0);
    const pendingQty = tierRows
      .filter((r) => r.bookingStatus === 'pending')
      .reduce((sum, r) => sum + r.quantity, 0);
    const refundedQty = tierRows
      .filter((r) => r.bookingStatus === 'refunded')
      .reduce((sum, r) => sum + r.quantity, 0);
    const checkedInCount = tierRows.filter((r) => r.checkedIn).length;
    const revenue = tierRows
      .filter((r) => r.bookingStatus === 'confirmed')
      .reduce((sum, r) => sum + r.expectedAmount, 0);

    summarySheet.addRow({
      col1: tt.name,
      col2: Number(tt.price),
      col3: tt.quantityCap,
      col4: confirmedQty,
      col5: pendingQty,
      col6: refundedQty,
      col7: checkedInCount,
      col8: revenue,
    });
  }

  const txColumns: Partial<ExcelJS.Column>[] = [
    { header: 'Booking ID', key: 'bookingId', width: 38 },
    { header: 'Buyer Name', key: 'buyerName', width: 22 },
    { header: 'Buyer Contact', key: 'buyerContact', width: 24 },
    { header: 'Ticket Type', key: 'ticketTypeName', width: 20 },
    { header: 'Unit Price (INR)', key: 'unitPrice', width: 16 },
    { header: 'Qty', key: 'quantity', width: 8 },
    { header: 'Total Expected (INR)', key: 'expectedAmount', width: 18 },
    { header: 'Booking Status', key: 'bookingStatus', width: 15 },
    { header: 'Razorpay Order ID', key: 'razorpayOrderId', width: 24 },
    { header: 'Razorpay Payment ID', key: 'razorpayPaymentId', width: 24 },
    { header: 'Payment Status', key: 'paymentStatus', width: 15 },
    { header: 'Paid (INR)', key: 'paidAmount', width: 15 },
    { header: 'Reconciled', key: 'reconciledLabel', width: 12 },
    { header: 'Settled At (IST)', key: 'settledAtIst', width: 22 },
    { header: 'Checked In', key: 'checkedInLabel', width: 12 },
    { header: 'Gate', key: 'gateLabel', width: 14 },
    { header: 'Scanned At (IST)', key: 'scannedAtIst', width: 22 },
    { header: 'Booked At (IST)', key: 'bookedAtIst', width: 22 },
    { header: 'Classification', key: 'classification', width: 20 },
    { header: 'Reason', key: 'reason', width: 42 },
  ];

function formatHumanStatus(status: string | null | undefined): string {
  switch (status) {
    case 'confirmed':
      return 'Confirmed';
    case 'free_confirmed':
      return 'Free pass confirmed';
    case 'matched':
      return 'Matched';
    case 'pending':
      return 'Payment pending';
    case 'refund_requested':
      return 'Refund requested';
    case 'refunded':
      return 'Refunded';
    case 'expired':
      return 'Hold expired';
    case 'cancelled':
      return 'Cancelled';
    case 'unmatched_payment':
      return 'Late payment';
    case 'unmatched_booking':
      return 'Unmatched booking';
    case 'amount_mismatch':
      return 'Amount mismatch';
    default:
      return status ? status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : '—';
  }
}

  const toExportRow = (r: ReconciliationRow) => ({
    ...r,
    bookingStatus: formatHumanStatus(r.bookingStatus),
    classification: formatHumanStatus(r.classification),
    razorpayOrderId: r.razorpayOrderId ?? '—',
    razorpayPaymentId: r.razorpayPaymentId ?? '—',
    paymentStatus: r.paymentStatus ?? '—',
    reconciledLabel: r.reconciled ? 'Yes' : 'No',
    settledAtIst: formatIst(r.settledAt),
    checkedInLabel: r.checkedIn ? 'Yes' : 'No',
    gateLabel: r.gateLabel ?? '—',
    scannedAtIst: formatIst(r.scannedAt),
    bookedAtIst: formatIst(r.createdAt),
  });

  const populateTxSheet = (sheet: ExcelJS.Worksheet, sourceRows: ReconciliationRow[], highlightFlags: boolean) => {
    sheet.columns = txColumns;
    sheet.views = [{ state: 'frozen', ySplit: 1 }];
    sheet.autoFilter = { from: 'A1', to: 'T1' };
    styleHeaderRow(sheet.getRow(1));

    for (const r of sourceRows) {
      const added = sheet.addRow(toExportRow(r));
      for (const colKey of ['unitPrice', 'expectedAmount', 'paidAmount']) {
        const cell = added.getCell(colKey);
        if (typeof cell.value === 'number') {
          cell.numFmt = '₹#,##0.00';
        }
      }
      if (
        highlightFlags &&
        ['unmatched_payment', 'unmatched_booking', 'amount_mismatch'].includes(r.classification)
      ) {
        added.eachCell((cell) => {
          cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FFEBEBE6' },
          };
        });
      }
    }
  };

  // Sheet 2: All Transactions
  const allSheet = workbook.addWorksheet('All Transactions');
  populateTxSheet(allSheet, data.rows, true);

  // Sheet 3: Flags Only
  const flagsSheet = workbook.addWorksheet('Flags');
  populateTxSheet(flagsSheet, data.flaggedRows, true);

  const dateStr = new Date().toISOString().slice(0, 10);
  const filename = `${data.event.slug}-reconciliation-${dateStr}.xlsx`;
  return { workbook, filename };
}
