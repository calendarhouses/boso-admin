const BosoGuestSources = {
    emptyCounts() {
        return { Instagram: 0, Facebook: 0, Threads: 0 };
    },

    // На однакову дату першим є менший номер рядка Bookings.
    recordBooking(guest, booking, day, start, end) {
        if (day < start || day > end) return;
        const row = Number(booking.row) || Infinity;
        const first = guest.firstPeriodBooking;
        if (!first || day < first.day || (day.getTime() === first.day.getTime() && row < first.row)) {
            guest.firstPeriodBooking = { day, row, source: booking.source };
        }
    },

    countGuest(counts, source) {
        switch (String(source || '').replace(/\s+/g, '').toLowerCase()) {
            case 'instagram': case 'insta': case 'ig': counts.Instagram++; break;
            case 'facebook': case 'fb': counts.Facebook++; break;
            case 'threads': case 'thread': counts.Threads++; break;
        }
    },

    render(counts) {
        const colors = { Instagram: '#A32961', Facebook: '#175DB5', Threads: '#262626' };
        const cells = Object.keys(colors).map(source =>
            `<div style="flex:1;min-width:0;border-left:3px solid ${colors[source]};padding-left:8px;">
                <div style="font-size:12px;font-weight:600;color:#4B5563;">${source}</div>
                <strong style="font-size:19px;color:#111827;">${counts[source]}</strong>
            </div>`
        );
        return `<section style="margin-bottom:16px;">
            <h3 style="font-size:14px;font-weight:700;color:#111827;margin:0 0 8px;">Клієнти за джерелом залучення</h3>
            <div style="display:flex;gap:8px;">${cells.join('')}</div>
        </section>`;
    }
};
