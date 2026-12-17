/* BOSO exact New Year 2026 package. Vanilla browser + Apps Script V8. */
var BosoHolidayPackage = (function () {
  'use strict';
  var BASE = 38000;
  var WITH_ONE = 40000;
  function quote(options) {
    var o = options || {};
    var room = typeof o.roomName === 'string' ? o.roomName.trim().replace(/\s+/g, ' ') : '';
    var approvedStay = (o.checkIn === '2026-12-30' && o.checkOut === '2027-01-01') ||
      (o.checkIn === '2026-12-31' && o.checkOut === '2027-01-02');
    if (!/^Family № ?[234](?: \(сімейний котедж\))?$/i.test(room) || !approvedStay) {
      return { matched: false };
    }
    var chan = o.chanSelected === true;
    var sauna = o.saunaSelected === true;
    if (chan && sauna) return { matched: true, valid: false, reason: 'mutually-exclusive' };
    return { matched: true, valid: true, base: BASE, packageTotal: (chan || sauna) ? WITH_ONE : BASE,
      includedService: chan ? 'chan' : sauna ? 'sauna' : null };
  }
  return Object.freeze({ quote: quote });
}());
