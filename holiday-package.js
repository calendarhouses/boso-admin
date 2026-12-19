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

var BosoChristmas = (function () {
  var days=['2027-01-07','2027-01-08','2027-01-09'];
  function dateKey(v) {
    if (!(v instanceof Date)) return String(v||'').slice(0,10);
    return v.getFullYear()+'-'+String(v.getMonth()+1).padStart(2,'0')+'-'+String(v.getDate()).padStart(2,'0');
  }
  function rates(room) {
    var name=String(room && room.name || '').trim().toUpperCase();
    return /^FAMILY(?:$|[ №#0-9(])/.test(name)?[11500,10500,9500]:/^JUNIOR(?:$|[ №#0-9(])/.test(name)?[9000,8000,7000]:null;
  }
  function has(room,day){return !!rates(room) && days.indexOf(dateKey(day))!==-1;}
  function sum(room,start,end){var a=dateKey(start),b=dateKey(end),r=rates(room),n=days.filter(function(d){return a<=d && d<b;}).length;return r&&n?n*r[n-1]:0;}
  function dayRate(room, day, start, end){if (!has(room,day)) return 0; var a=dateKey(start),b=dateKey(end),k=dateKey(day),n=start&&end&&a<=k&&k<b?days.filter(function(d){return a<=d&&d<b;}).length:1;return rates(room)[n-1];}
  return Object.freeze({has:has,sum:sum,dayRate:dayRate});
}());
