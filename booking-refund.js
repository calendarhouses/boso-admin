let bosoRefundBooking = null;
let bosoRefundQuote = null;
let bosoRefundEditTarget = null;

const bosoRefundDialog = document.createElement('dialog');
bosoRefundDialog.id = 'bookingRefundDialog';
bosoRefundDialog.className = 'booking-refund-dialog';
bosoRefundDialog.setAttribute('aria-labelledby', 'bookingRefundTitle');
bosoRefundDialog.innerHTML = `
    <form class="booking-refund-form">
        <h2 id="bookingRefundTitle">Повернення за бронювання</h2>
        <label for="bookingRefundPercent">Який відсоток залишаємо?</label>
        <div class="booking-refund-percent">
            <input id="bookingRefundPercent" type="number" inputmode="decimal" min="0" max="100" step="0.01" required>
            <span aria-hidden="true">%</span>
        </div>
        <dl class="booking-refund-breakdown">
            <div><dt>Отримано</dt><dd data-refund-paid>—</dd></div>
            <div><dt>Утримуємо</dt><dd data-refund-retained>—</dd></div>
            <div class="booking-refund-total"><dt>До повернення</dt><dd data-refund-amount>—</dd></div>
        </dl>
        <p class="booking-refund-info">Підтвердження скасує бронювання. Переказ гостю потрібно зробити окремо.</p>
        <p class="booking-refund-message" role="status" hidden></p>
        <div class="booking-refund-actions">
            <button type="button" class="btn-secondary" data-refund-close>Закрити</button>
            <button type="submit" class="btn-primary" data-refund-confirm disabled>Підтвердити повернення</button>
        </div>
    </form>`;
document.body.appendChild(bosoRefundDialog);

const bosoRefundForm = bosoRefundDialog.querySelector('form');
const bosoRefundTitle = document.getElementById('bookingRefundTitle');
const bosoRefundButton = document.getElementById('adminRefundBtn');
const bosoRefundButtonLabel = bosoRefundButton.querySelector('span');
const bosoRefundPercent = document.getElementById('bookingRefundPercent');
const bosoRefundConfirm = bosoRefundDialog.querySelector('[data-refund-confirm]');
const bosoRefundClose = bosoRefundDialog.querySelector('[data-refund-close]');
const bosoRefundMessage = bosoRefundDialog.querySelector('.booking-refund-message');
const bosoRefundInfo = bosoRefundDialog.querySelector('.booking-refund-info');
const bosoRefundMoney = new Intl.NumberFormat('uk-UA', { style: 'currency', currency: 'UAH', maximumFractionDigits: 0 });

function bosoSetRefundBooking(booking) {
    bosoRefundBooking = booking;
    const available = booking && booking.id && !/скас/i.test(booking.status || '');
    bosoRefundButton.hidden = !(available || (booking && booking.refund));
    bosoRefundButtonLabel.textContent = booking && booking.refund && /скас/i.test(booking.status || '') ? 'Деталі повернення' : 'Повернення';
}

function bosoShowRefundMessage(message) {
    bosoRefundMessage.textContent = message;
    bosoRefundMessage.hidden = !message;
}

function bosoUpdateRefundAmounts() {
    const fixed = bosoRefundQuote && bosoRefundQuote.refund;
    const paid = bosoRefundQuote && bosoRefundQuote.paidAmount;
    const valid = paid > 0 && bosoRefundPercent.validity.valid;
    const retained = fixed ? fixed.retainedAmount : valid
        ? Math.round(paid * Math.round(bosoRefundPercent.valueAsNumber * 100) / 10000)
        : null;
    const refund = retained === null ? null : paid - retained;
    const display = value => value == null ? '—' : bosoRefundMoney.format(value);
    bosoRefundDialog.querySelector('[data-refund-paid]').textContent = display(paid);
    bosoRefundDialog.querySelector('[data-refund-retained]').textContent = display(retained);
    bosoRefundDialog.querySelector('[data-refund-amount]').textContent = display(refund);
    bosoRefundConfirm.disabled = !(fixed || valid) || bosoRefundClose.disabled;
}

function bosoSetRefundQuote(result) {
    bosoRefundQuote = {
        paidAmount: result.refund ? result.refund.paidAmount : result.paidAmount,
        refund: result.refund
    };
    if (result.refund) bosoRefundPercent.value = result.refund.retainedPercent;
    bosoRefundPercent.disabled = !!result.refund;
    bosoRefundConfirm.hidden = !!result.completed;
    bosoRefundInfo.textContent = result.completed
        ? 'Бронювання скасовано. Тут збережено погоджену суму повернення.'
        : 'Підтвердження скасує бронювання. Переказ гостю потрібно зробити окремо.';
    bosoUpdateRefundAmounts();
}

function bosoOpenCompletedRefund(booking) {
    const refund = booking.refund;
    bosoRefundEditTarget = refund.incomeExcludedAt ? null : { bookingId: booking.id, revision: refund.revision || 0 };
    bosoRefundTitle.textContent = bosoRefundEditTarget ? 'Редагувати відсоток утримання' : 'Деталі повернення';
    bosoRefundConfirm.textContent = 'Зберегти зміни';
    bosoShowRefundMessage('');
    if (!bosoRefundDialog.open) bosoRefundDialog.showModal();

    if (bosoRefundEditTarget) {
        bosoSetRefundQuote({ paidAmount: refund.paidAmount });
        bosoRefundPercent.value = refund.retainedPercent;
        bosoRefundInfo.textContent = 'Зміна оновить суму доходу від відміни та суму до повернення.';
        bosoUpdateRefundAmounts();
        bosoRefundPercent.focus();
    } else {
        bosoSetRefundQuote({ refund, completed: true });
        bosoRefundInfo.textContent = 'Дохід видалено зі звітів. Тут збережено розрахунок повернення.';
    }
}

function bosoRenderRefundIncomeActions(bookingId) {
    const id = encodeURIComponent(bookingId);
    return `<div class="fin-group-item-actions">
        <button type="button" class="btn-secondary" data-refund-action="edit" data-booking-id="${id}">Редагувати</button>
        <button type="button" class="btn-outline-danger" data-refund-action="delete" data-booking-id="${id}">Видалити</button>
    </div>`;
}

function bosoApplyRefundResult(bookingId, refund) {
    const booking = allBookings.find(b => String(b.id) === String(bookingId));
    if (booking) booking.refund = refund;
    if (bosoRefundBooking && String(bosoRefundBooking.id) === String(bookingId)) bosoRefundBooking.refund = refund;
    if (document.getElementById('view-reports').style.display !== 'none') calculateAnalytics();
}

document.getElementById('financeTableBody').addEventListener('click', event => {
    const button = event.target.closest('[data-refund-action]');
    if (!button || button.disabled) return;
    const bookingId = decodeURIComponent(button.dataset.bookingId);
    const booking = allBookings.find(b => String(b.id) === bookingId);
    if (!booking?.refund || booking.refund.incomeExcludedAt) return;
    if (button.dataset.refundAction === 'edit') {
        bosoOpenCompletedRefund(booking);
        return;
    }

    const expectedRevision = booking.refund.revision || 0;
    openCustomConfirm(
        'Видалити дохід від відміни?',
        'Сума зникне зі звітів. Розрахунок повернення залишиться в деталях скасованої броні.',
        async () => {
            closeCustomConfirm();
            button.disabled = true;
            try {
                const result = await bosoSendRefundRequest('deleteBookingRefundIncome', bookingId, { expectedRevision });
                if (result.refund) bosoApplyRefundResult(bookingId, result.refund);
                showToast(result.success ? 'Дохід видалено зі звітів.' : 'Запис не видалено. Оновіть дані й повторіть дію.');
            } catch {
                showToast('Відповідь сервера не отримано. Повторіть видалення.');
            } finally {
                button.disabled = false;
            }
        }
    );
});

async function bosoSendRefundRequest(action, bookingId, details = {}) {
    const response = await BosoAuth.apiFetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action, bookingId, ...details })
    });
    return response.json();
}

bosoRefundButton.addEventListener('click', async () => {
    const booking = bosoRefundBooking;
    if (!booking || bosoRefundDialog.open) return;
    if (booking.refund && /скас/i.test(booking.status || '')) {
        bosoOpenCompletedRefund(booking);
        return;
    }
    bosoRefundEditTarget = null;
    bosoRefundTitle.textContent = 'Повернення за бронювання';
    bosoRefundConfirm.textContent = 'Підтвердити повернення';
    bosoRefundForm.reset();
    bosoRefundDialog.showModal();
    bosoRefundPercent.disabled = true;
    bosoRefundConfirm.hidden = false;
    bosoRefundQuote = null;
    bosoUpdateRefundAmounts();
    bosoShowRefundMessage('');
    bosoRefundInfo.textContent = 'Підтвердження скасує бронювання. Переказ гостю потрібно зробити окремо.';
    bosoShowRefundMessage('Уточнюємо суму оплати…');
    // Ідентифікуємо відкриття діалогу, щоб запізніла відповідь не підмінила інше бронювання.
    const quoteRequest = {};
    bosoRefundQuote = quoteRequest;
    try {
        const result = await bosoSendRefundRequest('quoteBookingRefund', booking.id);
        if (!bosoRefundDialog.open || bosoRefundQuote !== quoteRequest) return;
        bosoShowRefundMessage(result.success ? '' : (result.message || 'Не вдалося отримати суму оплати.'));
        if (!result.success) return;
        bosoSetRefundQuote(result);
        if (!bosoRefundPercent.disabled) bosoRefundPercent.focus();
    } catch {
        if (bosoRefundDialog.open && bosoRefundQuote === quoteRequest) bosoShowRefundMessage('Не вдалося отримати суму оплати.');
    }
});

bosoRefundPercent.addEventListener('input', bosoUpdateRefundAmounts);
bosoRefundClose.addEventListener('click', () => bosoRefundDialog.close());
bosoRefundDialog.addEventListener('cancel', event => {
    if (bosoRefundClose.disabled) event.preventDefault();
});
bosoRefundForm.addEventListener('submit', async event => {
    event.preventDefault();
    const editTarget = bosoRefundEditTarget;
    const bookingId = editTarget ? editTarget.bookingId : bosoRefundBooking?.id;
    if (!bookingId || bosoRefundConfirm.disabled || bosoRefundConfirm.hidden) return;

    const retainedPercent = bosoRefundPercent.valueAsNumber;
    bosoRefundClose.disabled = true;
    bosoRefundConfirm.disabled = true;
    bosoRefundPercent.disabled = true;
    bosoShowRefundMessage(editTarget ? 'Зберігаємо зміни…' : 'Оформлюємо повернення…');
    try {
        const result = await bosoSendRefundRequest(
            editTarget ? 'editBookingRefund' : 'confirmBookingRefund',
            bookingId,
            editTarget
                ? { retainedPercent, expectedRevision: editTarget.revision }
                : { retainedPercent, expectedPaidAmount: bosoRefundQuote.paidAmount }
        );
        if (editTarget) {
            if (result.refund) bosoApplyRefundResult(bookingId, result.refund);
            if (!result.success) {
                if (result.refund) bosoOpenCompletedRefund({ id: bookingId, refund: result.refund });
                bosoShowRefundMessage(result.message || 'Не вдалося зберегти зміни.');
                return;
            }
            bosoRefundDialog.close();
            showToast('Відсоток утримання оновлено.');
            return;
        }
        if (!result.success) {
            if (result.paidAmount || result.refund) bosoSetRefundQuote(result);
            bosoShowRefundMessage(result.message || 'Не вдалося оформити повернення.');
            return;
        }
        const booking = allBookings.find(b => String(b.id) === String(bookingId));
        if (booking) Object.assign(booking, { status: 'Скасовано', refund: result.refund });
        bosoRefundDialog.close();
        closeDrawer();
        showToast('Повернення оформлено. Бронювання скасовано.');
        await silentSync();
    } catch {
        bosoShowRefundMessage('Відповідь сервера не отримано. Повторіть підтвердження.');
    } finally {
        bosoRefundClose.disabled = false;
        bosoRefundPercent.disabled = !!bosoRefundQuote?.refund;
        bosoUpdateRefundAmounts();
    }
});
