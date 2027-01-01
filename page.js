/* مستشفى تاون · عيادة الأطفال — القائمة التي تقود الصفحة.
   640vh · 9.0 ثانية محسوسة · 7 لقطات · 22 حدثًا · قطع: بلا قطع أو مباشر فقط. */
(function () {
  'use strict';

  var LIST = [
    {
      name: 'الواجهة', from: 0, to: 110, cut: 'none', role: 1,
      el: '#s1',
      init: [
        { target: '.l1', set: { yPercent: 110 } },
        { target: '.l2', set: { yPercent: 110 } },
        { target: '.s1-top .kicker', set: { opacity: 0 } },
        { target: '.s1-top .meta', set: { opacity: 0 } },
        /* الباند يبدأ ظاهرًا جزئيًا عند 0vh: المكان يُعرَف من أول إطار، ويكمل صعوده مع التمرير */
        { target: '.band', set: { yPercent: 18 } }
      ],
      /* الافتتاح بالزمن عند التحميل: عند 0vh لم يتحرك شيء بعد */
      intro: [
        { label: 'التسمية والمنطقة والمواعيد', ms: 0, dur: 260, target: '.s1-top .kicker, .s1-top .meta', to: { opacity: 1 } },
        { label: 'سطرا العنوان يصعدان من القناع', ms: 120, dur: 340, target: '.l1, .l2', to: { yPercent: 0 } }
      ],
      /* حدث واحد مربوط بالتمرير كما في الستوري بورد: الباند يكمل صعوده إلى 36% */
      events: [
        { label: 'الباند يكمل صعوده', at: 0.30, dur: 0.34, target: '.band', to: { yPercent: 0 } }
      ]
    },
    {
      name: 'الخوف', from: 110, to: 190, cut: 'hc', role: 2,
      seam: { ms: 440, mode: 'through', ease: 'soft', travel: 0.26, tail: 0.7 },
      el: '#s2',
      init: [
        { target: '.floor', set: { scaleX: 0 } },
        { target: '.mass', set: { opacity: 0, y: 10 } },
        { target: '.voice', set: { clipPath: 'inset(0 0 100% 0)' } }
      ],
      events: [
        { label: 'أرضية الكادر ترسم', at: 0.02, dur: 0.14, target: '.floor', to: { scaleX: 1 } },
        { label: 'الكتلة الصغيرة', at: 0.12, dur: 0.14, target: '.m-small', to: { opacity: 1, y: 0 } },
        { label: 'الكتلة الكبيرة بجانبها', at: 0.22, dur: 0.14, target: '.m-big', to: { opacity: 1, y: 0 } },
        { label: 'الجملة بكشف قناع واحد', at: 0.44, dur: 0.22, target: '.voice', to: { clipPath: 'inset(0 0 0% 0)' } }
      ]
    },
    {
      name: 'بنقعد على الأرض', from: 190, to: 250, cut: 'hc', role: 3,
      seam: { ms: 460, mode: 'through', ease: 'soft', travel: 0.24, tail: 0.7 },
      el: '#s3',
      init: [
        { target: '.s3-big', set: { opacity: 0 } },
        { target: '.s3-label', set: { opacity: 0, y: 8 } }
      ],
      events: [
        { label: 'السطر يملأ الكادر كاملًا بلا حركة', at: 0.0, dur: 0.02, target: '.s3-big', to: { opacity: 1 } },
        { label: 'التسمية تحته بكشف واحد', at: 0.34, dur: 0.16, target: '.s3-label', to: { opacity: 1, y: 0 } }
      ]
    },
    {
      name: 'الغرفة', from: 250, to: 450, cut: 'none', role: 4,
      seam: { ms: 560, mode: 'through', ease: 'soft', travel: 0.14, carry: '.s3-big' },
      el: '#s4',
      init: [
        { target: '.s4-photo', set: { scale: 1.02 } },
        { target: '.step', set: { opacity: 0, y: 14 } },
        { target: '.s4-line', set: { opacity: 0, y: 14 } }
      ],
      events: [
        { label: 'الكادر يثبت على الغرفة', at: 0.0, dur: 0.02, target: '.s4-photo', to: { scale: 1 } },
        { label: 'الوصول والتسجيل عند 20%', at: 0.20, dur: 0.10, target: '.st1', to: { opacity: 1, y: 0 } },
        { label: 'الكشف عند 40%', at: 0.40, dur: 0.10, target: '.st2', to: { opacity: 1, y: 0 } },
        { label: 'الخطة عند 60%', at: 0.60, dur: 0.10, target: '.st3', to: { opacity: 1, y: 0 } },
        { label: 'السطر عند 80%', at: 0.80, dur: 0.10, target: '.s4-line', to: { opacity: 1, y: 0 } }
      ]
    },
    {
      name: 'الكشف', from: 450, to: 500, cut: 'hc', role: 5,
      seam: { ms: 480, mode: 'through', ease: 'soft', travel: 0.12, carry: '.s4-photo' },
      el: '#s5',
      init: [
        { target: '.n1', set: { opacity: 0, y: 12 } },
        { target: '.n2', set: { opacity: 0, y: 12 } },
        { target: '.n3', set: { opacity: 0, y: 12 } },
        { target: '.src', set: { opacity: 0 } }
      ],
      events: [
        { label: 'الرقم الأول كاملًا، بلا عدّاد', at: 0.0, dur: 0.06, target: '.n1', to: { opacity: 1, y: 0 } },
        { label: 'الرقم الثاني عند 15%', at: 0.15, dur: 0.06, target: '.n2', to: { opacity: 1, y: 0 } },
        { label: 'الرقم الثالث عند 30%', at: 0.30, dur: 0.06, target: '.n3', to: { opacity: 1, y: 0 } }
      ]
    },
    {
      name: 'الكلام اللي بعدها', from: 500, to: 540, cut: 'hc', role: 6,
      seam: { ms: 440, mode: 'through', ease: 'stream', travel: 0.24 },
      el: '#s6',
      init: [
        { target: '.quote', set: { opacity: 0 } },
        { target: '.attr', set: { opacity: 0, y: 8 } }
      ],
      events: [
        { label: 'الجملة كاملة في كادر فارغ', at: 0.0, dur: 0.04, target: '.quote', to: { opacity: 1 } },
        { label: 'الاسم والتاريخ في إطار واحد', at: 0.60, dur: 0.14, target: '.attr', to: { opacity: 1, y: 0 } }
      ]
    },
    {
      name: 'الباب', from: 540, to: 640, cut: 'none', role: 7, fill: true,
      seam: { ms: 600, mode: 'through', ease: 'soft', travel: 0.14, carry: '.quote' },
      el: '#s7',
      init: [
        { target: '.door-info', set: { opacity: 0, y: 10 } },
        { target: '.door-btn', set: { y: 6 } },
        { target: '.door-tel', set: { opacity: 0 } }
      ],
      events: [
        { label: 'الكتلة كاملة: المدخل والعنوان والمواعيد', at: 0.0, dur: 0.02, target: '.door-info', to: { opacity: 1, y: 0 } },
        { label: 'الزر يثبت، بلا نبض', at: 0.50, dur: 0.10, target: '.door-btn', to: { y: 0 } },
        { label: 'السكون يصير فعلًا: ابعت اسم الطفل وسنه', at: 0.86, dur: 0.10, target: '.door-tel', to: { opacity: 1 } }
      ]
    }
  ];

  var cinema = window.Cinema.create({
    stage: '#cinema-stage',
    spacer: '#cinema-scroll',
    shots: LIST,
    pace: 1.4
  });

  window.__cinema = cinema;

  /* روابط التخطي: الكادر ثابت، فالنقلة تمرير لا مرساة */
  document.querySelectorAll('[data-goto]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      e.preventDefault();
      if (cinema) cinema.jump(parseFloat(a.getAttribute('data-goto')));
      var t = document.querySelector(a.getAttribute('href'));
      if (t) { var f = t.querySelector('a,button'); if (f) f.focus({ preventScroll: true }); }
    });
  });
  document.querySelectorAll('.door a').forEach(function (a) {
    a.addEventListener('focus', function () {
      var v = cinema ? cinema.currentVh() : 0;
      if (v < 535 || v > 645) { if (cinema) cinema.jump(542); }
    });
  });
})();
