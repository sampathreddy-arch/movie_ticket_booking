/* global API, UI */
(async function () {
  'use strict';
  const user = await UI.initLayout({ requireAuth: true });
  if (!user) return;

  const root = document.getElementById('ticketPage');
  const bookingId = UI.getQuery('booking');
  let booking = null;

  if (!bookingId) {
    root.innerHTML = `<div class="section container">${UI.emptyState({
      icon: '🎟️',
      title: 'No ticket selected',
      message: 'Choose a booking from My Bookings to open its digital ticket.',
      action: `<a class="btn btn-primary" href="${UI.pagePath('my-bookings.html')}">My bookings</a>`
    })}</div>`;
    return;
  }

  function barcodeMarkup(id) {
    let hash = 0;
    for (let index = 0; index < id.length; index += 1) hash = (hash * 31 + id.charCodeAt(index)) >>> 0;
    const bars = [];
    for (let index = 0; index < 54; index += 1) {
      hash = (hash * 1664525 + 1013904223) >>> 0;
      const width = (hash % 3) + 1;
      const height = 32 + ((hash >>> 3) % 24);
      bars.push(`<span style="width:${width}px;height:${height}px"></span>`);
    }
    return bars.join('');
  }

  function render() {
    const show = booking.show;
    const cancelled = booking.bookingStatus === 'cancelled';
    document.title = `${cancelled ? 'Cancelled ticket' : 'Digital ticket'} · ${show?.movieName || 'CineVault'}`;

    root.innerHTML = `
      <div class="section container">
        <div class="no-print" style="display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;margin-bottom:26px">
          <div>
            <span class="eyebrow">Digital ticket</span>
            <h1 style="font-family:var(--font-display);font-size:clamp(2.4rem,5vw,3.8rem);font-weight:400;margin:0">YOUR CINEMA PASS</h1>
          </div>
          <div class="flex gap-1 flex-wrap">
            <a class="btn btn-secondary" href="${UI.pagePath('my-bookings.html')}">← My bookings</a>
            <button class="btn btn-secondary" type="button" id="printTicket">Print ticket</button>
            <button class="btn btn-primary" type="button" id="downloadTicket">Download ticket</button>
          </div>
        </div>

        <div class="print-heading">
          <h2>${UI.escape(show?.movieName || 'CineVault ticket')}</h2>
          <p>${UI.escape(booking.bookingId)}</p>
        </div>

        <article class="digital-ticket" id="digitalTicket">
          ${cancelled ? '<div class="cancelled-watermark"><span>CANCELLED</span></div>' : ''}
          <div class="ticket-main">
            <div class="ticket-brand"><span class="brand-mark">C</span> CINE<span style="color:var(--accent-bright)">VAULT</span></div>
            <div class="ticket-movie">
              ${show?.posterUrl ? `<img src="${UI.escape(show.posterUrl)}" alt="" data-poster>` : ''}
              <div>
                <h2>${UI.escape(show?.movieName || 'Show unavailable')}</h2>
                <p>${show ? `${UI.escape(show.genre)} · ${UI.escape(show.language)} · ${UI.duration(show.duration)}` : 'The show record was removed from the catalogue.'}</p>
                <p>${show ? `${UI.escape(show.theatreName)} · ${UI.escape(show.screenNumber)}` : ''}</p>
                ${UI.statusBadge(booking.bookingStatus)}
              </div>
            </div>
            <div class="ticket-grid">
              <div class="ticket-field"><small>Date</small><strong>${show ? UI.dateOnly(show.showTime) : '—'}</strong></div>
              <div class="ticket-field"><small>Time</small><strong>${show ? UI.timeOnly(show.showTime) : '—'}</strong></div>
              <div class="ticket-field"><small>Seats</small><strong>${booking.seats.map(UI.escape).join(', ')}</strong></div>
              <div class="ticket-field"><small>Attendee</small><strong>${UI.escape(booking.attendee?.name || user.name)}</strong></div>
              <div class="ticket-field"><small>Seat count</small><strong>${booking.seats.length}</strong></div>
              <div class="ticket-field"><small>Total</small><strong>${UI.currency(booking.totalAmount)}</strong></div>
            </div>
            <p class="text-muted" style="font-size:.62rem;margin-top:24px">Present this digital ticket at the auditorium. Booking closes 15 minutes before showtime. This is an academic demo and not a real cinema ticket.</p>
          </div>
          <div class="ticket-stub">
            <span class="stub-label">Booking reference</span>
            <span class="stub-id">${UI.escape(booking.bookingId)}</span>
            <div class="barcode" aria-hidden="true">${barcodeMarkup(booking.bookingId)}</div>
            <span class="stub-label">Scan not required · demo</span>
            <span class="stub-label">Booked ${UI.dateOnly(booking.bookingDate)}</span>
          </div>
        </article>

        <div class="no-print text-center mt-3">
          <p class="text-muted" style="font-size:.72rem">Ticket ID ${UI.escape(booking.bookingId)} · ${cancelled ? 'This booking has been cancelled.' : 'Keep this reference for entry.'}</p>
        </div>
      </div>`;

    document.getElementById('printTicket').addEventListener('click', () => window.print());
    document.getElementById('downloadTicket').addEventListener('click', downloadTicket);
  }

  function downloadTicket() {
    const show = booking.show;
    const element = document.getElementById('digitalTicket');
    const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><title>${UI.escape(booking.bookingId)} — CineVault</title>
<style>
body{font-family:Arial,sans-serif;background:#f4f4f4;padding:30px;color:#111}
.ticket{max-width:760px;margin:0 auto;background:#fff;border:2px solid #222;border-radius:14px;overflow:hidden}
.head{background:#111;color:#fff;padding:18px 24px;font-size:22px;letter-spacing:2px}
.body{padding:24px;display:grid;grid-template-columns:1.4fr 1fr;gap:24px}
h1{margin:0 0 6px;font-size:26px}p{margin:4px 0;color:#555}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:20px}
small{display:block;text-transform:uppercase;font-size:10px;letter-spacing:1px;color:#777}strong{font-size:15px}
.stub{border-left:1px dashed #aaa;padding:24px;text-align:center;background:#fafafa}
.id{font-weight:bold;word-break:break-all;font-size:15px;margin:12px 0}
.note{margin-top:20px;font-size:11px;color:#777}
@media print{body{background:#fff;padding:0}.ticket{border-color:#999}}
</style></head>
<body><div class="ticket">
<div class="head">CINEVAULT · DIGITAL TICKET</div>
<div class="body"><div>
<h1>${UI.escape(show?.movieName || 'Show unavailable')}</h1>
<p>${show ? `${UI.escape(show.theatreName)} · ${UI.escape(show.screenNumber)}` : ''}</p>
<p>${show ? `${UI.dateOnly(show.showTime)} at ${UI.timeOnly(show.showTime)}` : ''}</p>
<div class="grid">
<div><small>Attendee</small><strong>${UI.escape(booking.attendee?.name || user.name)}</strong></div>
<div><small>Seats</small><strong>${booking.seats.map(UI.escape).join(', ')}</strong></div>
<div><small>Amount</small><strong>${UI.currency(booking.totalAmount)}</strong></div>
<div><small>Status</small><strong>${UI.escape(booking.bookingStatus)}</strong></div>
</div>
<div class="note">Academic demo ticket. Not valid for real cinema entry. Booking ID ${UI.escape(booking.bookingId)}.</div>
</div><div class="stub"><small>Booking reference</small><div class="id">${UI.escape(booking.bookingId)}</div><p>${booking.seats.length} seat(s)</p><p>${UI.currency(booking.totalAmount)}</p></div></div>
</div></body></html>`;

    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `cinevault-ticket-${booking.bookingId}.html`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    UI.toast('Ticket downloaded as a printable HTML file.', 'success');
    void element;
  }

  try {
    const response = await API.get(`/bookings/${encodeURIComponent(bookingId)}`);
    booking = response.booking;
    render();
  } catch (error) {
    root.innerHTML = `<div class="section container">${UI.emptyState({
      icon: '!',
      title: 'Ticket unavailable',
      message: error.message,
      action: `<a class="btn btn-primary" href="${UI.pagePath('my-bookings.html')}">My bookings</a>`
    })}</div>`;
  }
})();
