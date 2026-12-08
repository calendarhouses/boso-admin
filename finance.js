const BOSO_CANCELLATION_FEE_CATEGORY = '% за відміну бронювання';

function bosoKyivToday() {
    const parts = new Intl.DateTimeFormat('en', {
        timeZone: 'Europe/Kyiv', year: 'numeric', month: 'numeric', day: 'numeric'
    }).formatToParts(new Date());
    const value = type => Number(parts.find(part => part.type === type).value);
    return new Date(value('year'), value('month') - 1, value('day'));
}

function bosoCollectBookingIncome(bookings, startDate, endDate) {
    const breakdown = { base: 0, guests: 0, pets: 0, earlyLate: 0, services: {} };
    const serviceNames = {};
    const serviceItems = {};
    let total = 0;
    const end = new Date(Math.min(bosoDateOnly(endDate), bosoKyivToday()));
    const before = bosoDateOnly(startDate);
    before.setDate(before.getDate() - 1);
    if (end <= before) return { total, breakdown, serviceNames, serviceItems };

    bookings.forEach(b => {
        if (/скас/i.test(b.status || '')) return;
        const inD = parseSafeDate(b.checkIn);
        const outD = parseSafeDate(b.checkOut);
        const price = Number(b.totalPrice) || 0;
        if (!Number.isFinite(+inD) || !Number.isFinite(+outD) || inD > end || price <= 0) return;

        const paidAt = date => Math.min(bosoPaidUntilDate(b, date), bosoEarnedAtDate(inD, outD, price, date));
        const income = Math.max(0, paidAt(end) - paidAt(before));
        if (!income) return;
        total += income;

        const nights = Math.max(1, Math.round((outD - inD) / 86400000));
        const room = roomsList.find(r => b.cottage && b.cottage.includes(r.short));
        const cap = room ? room.capacity : 2;
        const extraPrice = room && room.extraGuestPrice !== undefined ? room.extraGuestPrice : 2500;
        const extraGuests = Math.max(0, (parseInt(b.guests) || 2) - cap);
        const feeGuests = b.extraGuestFee !== undefined && b.extraGuestFee !== '' ? Number(b.extraGuestFee) : (extraGuests * extraPrice * nights);
        let feePets = 0;
        const bookingServiceParts = [];

        if (typeof BosoServices !== 'undefined') {
            const attr = BosoServices.attributeBookingServiceFees(b, customServicesList || [], nights);
            attr.lines.forEach(line => {
                if (line.onSite || line.amount <= 0) return;
                if (line.kind === 'pets') {
                    feePets += line.amount;
                } else {
                    bookingServiceParts.push(line);
                }
            });
            if (!Object.keys(attr.selected || {}).length) {
                feePets = b.petFee !== undefined && b.petFee !== '' ? Number(b.petFee) : ((b.pets === 'Так' || b.pets === true) ? (500 + 200 * nights) : 0);
                const feeDayGuests = b.dayGuestFee !== undefined && b.dayGuestFee !== '' ? Number(b.dayGuestFee) : 0;
                const feeCrib = b.cribFee !== undefined && b.cribFee !== '' ? Number(b.cribFee) : (String(b.comment || '').includes('🛏️ Дитяче ліжечко: Так') ? 500 : 0);
                const daySvc = BosoServices.findServiceByNameHint(customServicesList || [], 'dayGuests');
                const cribSvc = BosoServices.findServiceByNameHint(customServicesList || [], 'crib');
                if (feeDayGuests > 0) {
                    const part = { id: daySvc ? daySvc.id : 'dayGuests', name: daySvc ? daySvc.name : 'Денні гості', kind: 'dayGuests', amount: feeDayGuests };
                    bookingServiceParts.push(part);
                }
                if (feeCrib > 0) {
                    const part = { id: cribSvc ? cribSvc.id : 'crib', name: cribSvc ? cribSvc.name : 'Дитяче ліжечко', kind: 'crib', amount: feeCrib };
                    bookingServiceParts.push(part);
                }
            } else if (attr.leftoverOther > 0) {
                bookingServiceParts.push({ id: 'other', name: 'Інший дохід', kind: 'other', amount: attr.leftoverOther });
            }
        } else {
            feePets = b.petFee !== undefined && b.petFee !== '' ? Number(b.petFee) : ((b.pets === 'Так' || b.pets === true) ? (500 + 200 * nights) : 0);
            const feeDayGuests = b.dayGuestFee !== undefined && b.dayGuestFee !== '' ? Number(b.dayGuestFee) : 0;
            const feeCrib = b.cribFee !== undefined && b.cribFee !== '' ? Number(b.cribFee) : 0;
            if (feeDayGuests > 0) {
                bookingServiceParts.push({ id: 'dayGuests', name: 'Денні гості', kind: 'dayGuests', amount: feeDayGuests });
            }
            if (feeCrib > 0) {
                bookingServiceParts.push({ id: 'crib', name: 'Дитяче ліжечко', kind: 'crib', amount: feeCrib });
            }
        }

        const feeEarlyLate = (Number(b.earlyFee) || 0) + (Number(b.lateFee) || 0);
        let remaining = income;
        const allocate = fee => {
            const part = Math.min(remaining, Math.max(0, Math.round((Number(fee) || 0) * income / price)));
            remaining -= part;
            return part;
        };
        breakdown.guests += allocate(feeGuests);
        breakdown.pets += allocate(feePets);
        breakdown.earlyLate += allocate(feeEarlyLate);
        bookingServiceParts.forEach(line => {
            const amount = allocate(line.amount);
            if (!amount) return;
            const id = String(line.id);
            breakdown.services[id] = (breakdown.services[id] || 0) + amount;
            serviceNames[id] = line.name;
            if (!serviceItems[id]) serviceItems[id] = [];
            serviceItems[id].push(bosoBookingDetailRow(b, amount, ''));
        });
        breakdown.base += remaining;
    });
    return { total, breakdown, serviceNames, serviceItems };
}

function bosoBookingRefundIncome(bookings) {
    return bookings.filter(b => /скас/i.test(b.status || '') && b.refund && !b.refund.incomeExcludedAt && b.refund.retainedAmount > 0)
        .map(b => ({
            id: 'refund-' + b.id,
            category: BOSO_CANCELLATION_FEE_CATEGORY,
            type: 'income',
            date: b.refund.date,
            amount: b.refund.retainedAmount,
            comment: 'Бронювання ' + b.id + ' · ' + b.refund.retainedPercent.toLocaleString('uk-UA') + '%',
            auto: true,
            bookingRefund: true,
            bookingId: String(b.id)
        }));
}

function bosoFinanceShare(amount, total) {
    return total > 0 ? 100 * amount / total : 0;
}

function bosoFormatFinanceShare(share) {
    if (share > 0 && share < 0.1) return '&lt;0,1%';
    return share.toLocaleString('uk-UA', { maximumFractionDigits: 1 }) + '%';
}

function bosoFinanceShareMeter(amount, total, isIncome) {
    const share = bosoFinanceShare(amount, total);
    return `<div class="fin-share ${isIncome ? 'fin-share-income' : 'fin-share-expense'}">
        <span class="fin-share-track" aria-hidden="true"><span style="width:${Math.min(100, share)}%"></span></span>
        <span class="fin-share-value">${bosoFormatFinanceShare(share)}</span>
    </div>`;
}

// Групуємо платежі один раз для всіх повних місяців вибраного періоду.
function bosoTaxPaymentsByMonth(monthKeys) {
    const months = new Map(monthKeys.map(key => [key, { fop: 0, wayforpay: 0 }]));
    function add(rawDate, method, note, amount) {
        const value = Math.round(Number(amount) || 0);
        if (value <= 0) return;
        const date = parseSafeDate(rawDate);
        if (!date || isNaN(date.getTime())) return;
        const key = date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0');
        const totals = months.get(key);
        if (!totals) return;
        const normalized = bosoNormalizePaymentMethod(method, note);
        if (normalized === 'WayForPay') totals.wayforpay += value;
        else if (normalized === 'ФОП') totals.fop += value;
    }
    (allBookings || []).forEach(booking => {
        if (/скас/i.test(booking.status || '')) return;
        bosoGetBookingPayments(booking).forEach(p => add(p.date, p.method, p.note, p.amount));
    });
    (transactions || []).forEach(t => {
        if (t.type === 'income' && !String(t.id || '').startsWith('auto-')) {
            add(t.date, t.paymentMethod || 'Готівка', '', t.amount);
        }
    });
    return months;
}
