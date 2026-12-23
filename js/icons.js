/* icons.js — small SVG drawings stored locally (no internet needed). */
(function (root) {
  'use strict';
  const paths = {
    prayer: '<path d="M4 21V12c0-4 4-5 8-9 4 4 8 5 8 9v9"/><path d="M10 21v-4a2 2 0 0 1 4 0v4M2 21h20"/>',
    exercise: '<path d="M6 7v10M3 9.5v5M18 7v10M21 9.5v5M6 12h12"/>',
    sport: '<circle cx="12" cy="12" r="9"/><path d="M12 3v18M3 12h18M5.6 5.6c4 3 4 9.800 0 12.800M18.400 5.600c-4 3-4 9.800 0 12.800"/>',
    sleep: '<path d="M20 14.5A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z"/>',
    book: '<path d="M12 6c-2-1.500-5-2-8-1.500V19c3-.500 6 0 8 1.500 2-1.500 5-2 8-1.500V4.500C17 4 14 4.500 12 6zM12 6v14.500"/>',
    water: '<path d="M12 3s7 7.200 7 12a7 7 0 0 1-14 0c0-4.800 7-12 7-12z"/>',
    food: '<path d="M7 3v7a2 2 0 0 0 4 0V3M9 3v18M17 21V3c-2 1-3 4-3 7v3h3"/>',
    work: '<rect x="3" y="8" width="18" height="12" rx="2"/><path d="M9 8V5h6v3M3 13h18"/>',
    heart: '<path d="M12 20S3 14.500 3 8.800A4.700 4.700 0 0 1 12 7a4.700 4.700 0 0 1 9 1.800C21 14.500 12 20 12 20z"/>',
    walk: '<circle cx="13" cy="4" r="1.800"/><path d="M13 8l-2 6 3 3v4M11 14l-3 7M13 8l3 4h3M13 8l-5 2v3"/>',
    pen: '<path d="M4 20l1-4L16 5l3 3L8 19l-4 1zM14 7l3 3"/>',
    star: '<path d="M12 3l2.800 5.700 6.200.900-4.500 4.400 1.100 6.200L12 17.300l-5.600 2.900 1.100-6.200L3 9.600l6.200-.9z"/>',
    check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>',
    flame: '<path d="M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-2.500 1.500-4 2.500-5 0 2 1 3 2 3 1.500-2.500.500-6 1.500-9z"/>',
    home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',
    moon: '<path d="M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z"/><path d="M16 3v4M14 5h4"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    settings: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2.200"/><circle cx="8" cy="17" r="2.200"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    edit: '<path d="M4 20l1-4L16 5l3 3L8 19l-4 1zM14 7l3 3"/>',
    next: '<path d="M15 5l-7 7 7 7"/>',
    prev: '<path d="M9 5l7 7-7 7"/>'
  };
  root.icon = (name, cls) =>
    `<svg class="icon ${cls || ''}" viewBox="0 0 24 24" aria-hidden="true">${paths[name] || paths.check}</svg>`;
})(this);
