import { FormEvent, useState } from 'react';
import { Check, Copy, Download, RotateCcw, Search, Send } from 'lucide-react';
import { motion } from 'motion/react';
import { toast } from 'sonner';
import { api } from '../services/api';
import { formatBookingStatus, formatInr } from '../utils/format';
import { downloadTicketPdf, downloadTicketPng } from '../utils/ticketPng';

export function LookupPage() {
  const [contact, setContact] = useState('');
  const [bookings, setBookings] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [refundBookingId, setRefundBookingId] = useState<string | null>(null);
  const [refundReason, setRefundReason] = useState('');
  const [submittingRefund, setSubmittingRefund] = useState(false);
  const [transferBookingId, setTransferBookingId] = useState<string | null>(null);
  const [transferName, setTransferName] = useState('');
  const [transferContact, setTransferContact] = useState('');
  const [submittingTransfer, setSubmittingTransfer] = useState(false);

  const handleSearch = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await api.lookupBookings(contact);
      setBookings(res.bookings);
      setSearched(true);
    } catch (err: any) {
      toast.error(err.message || 'Lookup failed');
    } finally {
      setLoading(false);
    }
  };

  const handleRequestRefund = async (e: FormEvent, bookingId: string) => {
    e.preventDefault();
    if (refundReason.trim().length < 5) {
      toast.error('Please enter a reason (at least 5 characters)');
      return;
    }
    setSubmittingRefund(true);
    try {
      await api.requestRefund(bookingId, contact, refundReason.trim());
      toast.success('Refund request submitted to the organizer');
      setBookings((prev) =>
        prev.map((b) =>
          b.id === bookingId
            ? { ...b, status: 'refund_requested', refundReason: refundReason.trim(), qrPayload: null }
            : b,
        ),
      );
      setRefundBookingId(null);
      setRefundReason('');
    } catch (err: any) {
      toast.error(err.message || 'Could not submit refund request');
    } finally {
      setSubmittingRefund(false);
    }
  };

  const copyText = async (text: string, label: string, friendly: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(label);
    toast.success(`${friendly} copied to clipboard`);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="mx-auto max-w-2xl px-4 py-8 space-y-4"
    >
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
        <h2 className="text-xl font-bold text-slate-900">Recover My Ticket</h2>
        <p className="mt-1 text-sm text-slate-500">
          Closed the app after paying? Enter the phone number or email you used to book.
        </p>
        <form onSubmit={handleSearch} className="mt-4 flex flex-col sm:flex-row gap-2">
          <input
            value={contact}
            onChange={(e) => setContact(e.target.value)}
            required
            minLength={5}
            placeholder="Email or phone number"
            className="min-h-[44px]"
          />
          <button
            className="inline-flex shrink-0 min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-500"
            type="submit"
          >
            <Search size={16} /> Find
          </button>
        </form>
      </div>

      {loading && (
        <div className="space-y-4 animate-pulse">
          {[0, 1].map((i) => (
            <div key={i} className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="h-5 w-52 rounded bg-slate-200" />
                <div className="h-5 w-20 rounded-full bg-slate-100" />
              </div>
              <div className="h-4 w-64 rounded bg-slate-100" />
              <div className="flex items-center gap-3 pt-1">
                <div className="h-24 w-24 rounded-xl bg-slate-200 shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-40 rounded bg-slate-100" />
                  <div className="h-8 w-44 rounded-lg bg-slate-100" />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {!loading && searched && bookings.length === 0 && (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 text-sm text-slate-500 shadow-sm">
          No bookings found for "{contact}".
        </div>
      )}

      {bookings.map((b) => (
        <div key={b.id} className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between gap-2">
            <strong className="text-slate-900">
              {b.ticketType?.event?.title} — {b.ticketType?.name} (x{b.quantity ?? 1})
            </strong>
            <span
              className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                b.isCheckedIn
                  ? 'border-cyan-200 bg-cyan-50 text-cyan-700'
                  : b.status === 'confirmed'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : b.status === 'refund_requested'
                      ? 'border-purple-200 bg-purple-50 text-purple-700'
                      : 'border-amber-200 bg-amber-50 text-amber-700'
              }`}
            >
              {b.isCheckedIn ? 'Admitted' : formatBookingStatus(b.status)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-mono break-all">Booking ID: {b.id}</span>
            <span>·</span>
            <span className="tabular-nums font-bold text-slate-900">{formatInr(b.amount)}</span>
            <button
              type="button"
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
              onClick={() => copyText(b.id, `id-${b.id}`, 'Booking ID')}
            >
              {copiedId === `id-${b.id}` ? <Check size={12} /> : <Copy size={12} />}
              {copiedId === `id-${b.id}` ? 'Copied ID' : 'Copy ID'}
            </button>
            {b.status === 'confirmed' && !b.isCheckedIn && (
              <>
                <button
                  type="button"
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1.5 text-xs font-medium text-violet-700 hover:bg-violet-100"
                  onClick={() => {
                    setTransferBookingId(transferBookingId === b.id ? null : b.id);
                    setRefundBookingId(null);
                    setTransferName('');
                    setTransferContact('');
                  }}
                >
                  <Send size={12} /> Transfer
                </button>
                <button
                  type="button"
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-100"
                  onClick={() => {
                    setRefundBookingId(refundBookingId === b.id ? null : b.id);
                    setTransferBookingId(null);
                    setRefundReason('');
                  }}
                >
                  <RotateCcw size={12} /> Request Refund
                </button>
              </>
            )}
          </div>

          {b.isCheckedIn && (
            <div className="rounded-xl border border-cyan-200 bg-cyan-50 px-3 py-2 text-xs text-cyan-800">
              Checked in at the gate
              {b.firstCheckedInAt
                ? ` on ${new Date(b.firstCheckedInAt).toLocaleString('en-IN', {
                    timeZone: 'Asia/Kolkata',
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}`
                : ''}
              . Transfers and refunds are disabled after entry.
            </div>
          )}

          {b.status === 'refund_requested' && (
            <div className="rounded-xl border border-purple-200 bg-purple-50 px-3 py-2 text-xs text-purple-800">
              Refund request pending organizer approval{b.refundReason ? `: "${b.refundReason}"` : '.'}
            </div>
          )}

          {transferBookingId === b.id && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setSubmittingTransfer(true);
                try {
                  await api.transferBooking(b.id, {
                    buyerContact: contact,
                    newBuyerName: transferName,
                    newBuyerContact: transferContact,
                  });
                  toast.success(`Ticket transferred to ${transferName}! Old QR invalidated.`);
                  setTransferBookingId(null);
                  const res = await api.lookupBookings(contact);
                  setBookings(res.bookings);
                } catch (err: any) {
                  toast.error(err.message || 'Transfer failed');
                } finally {
                  setSubmittingTransfer(false);
                }
              }}
              className="rounded-xl border border-violet-200 bg-violet-50/50 p-3.5 space-y-2.5"
            >
              <div className="text-xs font-semibold text-violet-900">
                Transfer Pass to Another Attendee (Old QR will stop working)
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  value={transferName}
                  onChange={(e) => setTransferName(e.target.value)}
                  required
                  minLength={2}
                  placeholder="Recipient Full Name"
                />
                <input
                  value={transferContact}
                  onChange={(e) => setTransferContact(e.target.value)}
                  required
                  placeholder="Recipient Email or Phone"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setTransferBookingId(null)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingTransfer}
                  className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
                >
                  {submittingTransfer ? 'Transferring...' : 'Confirm Transfer'}
                </button>
              </div>
            </form>
          )}

          {refundBookingId === b.id && (
            <form
              onSubmit={(e) => handleRequestRefund(e, b.id)}
              className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5"
            >
              <label>
                Reason for refund request
                <input
                  className="mt-1"
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  required
                  minLength={5}
                  placeholder="e.g. Unable to attend due to exam clash"
                />
              </label>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRefundBookingId(null)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingRefund}
                  className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
                >
                  {submittingRefund ? 'Submitting...' : 'Submit Refund Request'}
                </button>
              </div>
            </form>
          )}

          {b.qrPayload && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-600">Signed QR Token</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-500"
                    onClick={() =>
                      downloadTicketPng({
                        bookingId: b.id,
                        eventTitle: b.ticketType?.event?.title || 'Tixlo Event',
                        tierName: b.ticketType?.name || 'Pass',
                        buyerName: b.buyerName,
                        qrPayload: b.qrPayload,
                      }).then(() => toast.success('Ticket PNG saved!'))
                    }
                  >
                    <Download size={12} /> PNG
                  </button>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white hover:bg-slate-800"
                    onClick={() =>
                      downloadTicketPdf({
                        bookingId: b.id,
                        eventTitle: b.ticketType?.event?.title || 'Tixlo Event',
                        tierName: b.ticketType?.name || 'Pass',
                        buyerName: b.buyerName,
                        qrPayload: b.qrPayload,
                      }).then(() => toast.success('Ticket PDF saved!'))
                    }
                  >
                    <Download size={12} /> PDF
                  </button>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 rounded-lg bg-violet-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-violet-500"
                    onClick={() => copyText(b.qrPayload, `qr-${b.id}`, 'QR Token')}
                  >
                    {copiedId === `qr-${b.id}` ? <Check size={12} /> : <Copy size={12} />}
                    {copiedId === `qr-${b.id}` ? 'Copied QR!' : 'Copy QR Token'}
                  </button>
                </div>
              </div>
              <div className="break-all font-mono text-xs text-emerald-700">{b.qrPayload}</div>
            </div>
          )}
        </div>
      ))}
    </motion.div>
  );
}
