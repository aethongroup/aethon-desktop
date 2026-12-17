# 20 candidate marks for the Al-Mahdy app icon. Inner SVG markup on a 24x24 grid.
# Rendered white on the app's blue gradient tile, same as the shipped launcher icon.
ICONS = [
('brick stack', '''<g fill="none" stroke="#fff" stroke-width="1.9" stroke-linejoin="round">
<rect x="3" y="5.5" width="18" height="4.6" rx="0.9"/>
<rect x="5" y="10.1" width="14" height="4.4" rx="0.9"/>
<rect x="3" y="14.5" width="18" height="4.4" rx="0.9"/>
<path d="M9 5.5v4.6M15 5.5v4.6M11 10.1v4.4M8 14.5v4.4M16 14.5v4.4"/></g>'''),
('cement sack', '''<g stroke="#fff" stroke-width="2" stroke-linejoin="round" fill="none">
<path d="M6.6 8.8h10.8l1.4 2.6v7.4a2.2 2.2 0 0 1-2.2 2.2H7.4a2.2 2.2 0 0 1-2.2-2.2v-7.4z"/>
<path d="M6.6 8.8 7.6 5h8.8l1 3.8"/><path d="M8.4 13.6h7.2" stroke-width="1.6"/></g>'''),
('gravel pile', '''<g fill="#fff">
<path d="M1.8 19.6c1.7-6.6 4.1-9.9 6.3-9.9s4.6 3.3 6.3 9.9z"/>
<path d="M12.4 19.6c1.2-4.7 2.9-7 4.4-7s3.2 2.3 4.4 7z"/></g>'''),
('wheelbarrow', '''<g stroke="#fff" stroke-width="2" stroke-linecap="round" fill="none">
<path d="M3 8.2h13.2l-2.8 7.2H6.6z" fill="#fff" stroke-linejoin="round"/>
<circle cx="8.2" cy="18.6" r="2.2"/><path d="M16.2 8.2 20.6 4.4"/></g>'''),
('three-wheel loader', '''<g fill="none" stroke="#fff" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round">
<path d="M4.4 8.2h8.4l2.6 5.2H4.4z"/><path d="M13.4 8.2V5.4h4.2l2 8"/>
<circle cx="6.4" cy="17.6" r="2"/><circle cx="12.4" cy="17.6" r="2"/><circle cx="18.4" cy="17.6" r="2"/></g>'''),
('tipper truck', '''<g fill="none" stroke="#fff" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round">
<path d="M2.6 16.4V9.2h9.8l3.4 4.2v3z"/><path d="M15.8 13.4h3.2l2.4-5.6h-6.2"/>
<circle cx="6.6" cy="18" r="1.9"/><circle cx="17" cy="18" r="1.9"/></g>'''),
('shovel', '''<g fill="none" stroke="#fff" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round">
<path d="M12 3.2v8.4"/><path d="M9.6 3.2h4.8"/>
<path d="M7.8 11.6h8.4l-1.2 5.6a3 3 0 0 1-6 0z"/></g>'''),
('balance scale', '''<g fill="none" stroke="#fff" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round">
<path d="M12 4.2v15.2M7.4 19.4h9.2"/><path d="M4 7.4h16"/><circle cx="12" cy="4.2" r="1.3"/>
<path d="M4 7.4 1.8 12.6a2.9 2.9 0 0 0 4.4 0z"/><path d="M20 7.4l-2.2 5.2a2.9 2.9 0 0 0 4.4 0z"/></g>'''),
('ledger and pen', '''<g fill="none" stroke="#fff" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round">
<path d="M4.6 4.4h10.2a2 2 0 0 1 2 2v13.2H6.6a2 2 0 0 1-2-2z"/><path d="M4.6 15.6h12.2"/>
<path d="M7.6 8.2h5.6M7.6 11.2h4"/><path d="M19.4 3.4 21 5l-4.4 4.4-2.2.6.6-2.2z"/></g>'''),
('hard hat', '''<g fill="none" stroke="#fff" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round">
<path d="M4.4 12.2a7.6 7.6 0 0 1 15.2 0"/><path d="M2.8 12.2h18.4v2.2H2.8z"/>
<path d="M8.4 12V9.4M12 12V8.2M15.6 12v-2.6"/>
<path d="M4.4 18.4h15.2"/></g>'''),
('pallet of bricks', '''<g stroke="#fff" stroke-width="2" stroke-linejoin="round" fill="none">
<path d="M4.4 14.6h15.2"/><path d="M6 17.4h12"/>
<path d="M5.6 9.4h5.2v4.2H5.6zM13.2 9.4h5.2v4.2h-5.2zM8.8 4.8h6.4v4.2H8.8z"/></g>'''),
('single brick', '''<g stroke="#fff" stroke-width="2.2" stroke-linejoin="round" fill="none">
<rect x="2.6" y="8" width="18.8" height="8" rx="1.2"/></g>'''),
('sack pyramid', '''<g fill="none" stroke="#fff" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round">
<rect x="3.2" y="14.2" width="7.2" height="6" rx="1.4"/><rect x="13.6" y="14.2" width="7.2" height="6" rx="1.4"/>
<rect x="8.4" y="7.4" width="7.2" height="6" rx="1.4"/><path d="M11.4 3.6h1.2"/></g>'''),
('tyre', '''<g fill="none" stroke="#fff" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round">
<circle cx="12" cy="12" r="8.4"/><circle cx="12" cy="12" r="3.4"/>
<path d="M12 3.6v5M12 15.4v5M3.6 12h5M15.4 12h5"/></g>'''),
('bucket of stones', '''<g fill="none" stroke="#fff" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round">
<path d="M4.6 9.4h14.8l-1.7 9.2a2 2 0 0 1-2 1.6H8.3a2 2 0 0 1-2-1.6z"/>
<circle cx="9" cy="6.6" r="1.9"/><circle cx="14.2" cy="5.6" r="1.5"/><circle cx="15.6" cy="9" r="1.2"/></g>'''),
('box truck', '''<g stroke="#fff" stroke-width="2" stroke-linejoin="round" fill="none">
<path d="M2.6 16.6V6.4h11.2v10.2z" fill="#fff"/><path d="M13.8 9.2h3.6l3 4v3.4h-6.6z"/>
<circle cx="7" cy="18.2" r="1.9"/><circle cx="17" cy="18.2" r="1.9"/></g>'''),
('yard gate', '''<g fill="none" stroke="#fff" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round">
<path d="M4 20.4V7.2l8-3.6 8 3.6v13.2"/><path d="M4 12.4h16M4 16.4h16"/>
<path d="M9 20.4v-4M15 20.4v-4"/></g>'''),
('tally board', '''<g stroke="#fff" stroke-width="2.2" stroke-linecap="round">
<path d="M6.4 6.2v11.6M10.2 6.2v11.6M14 6.2v11.6M17.8 6.2v11.6"/>
<path d="M4.6 15.6 19.6 8.2"/></g>'''),
('solid cube', '''<g stroke="#fff" stroke-width="2" stroke-linejoin="round" fill="none">
<path d="M12 3.4 20.6 8v8L12 20.6 3.4 16V8z"/>
<path d="M3.4 8 12 12.6 20.6 8M12 12.6v8"/></g>'''),
('brick on gravel', '''<g stroke="#fff" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" fill="none">
<path d="M8 3.2h8v3.8H8z"/>
<path d="M2 20.6c1.8-6 4.9-9 8.4-9s6.6 3 8.4 9z" fill="#fff"/></g>'''),
]
AR = {1:'طوب مرصوف',2:'شكارة أسمنت',3:'كومة زلط',4:'عربية زلط',5:'تريسكل',6:'قلاب',7:'مجرفة',8:'ميزان',
9:'دفتر وقلم',10:'خوذة سلامة',11:'طبلية طوب',12:'طوبة',13:'هرم شكاير',14:'كاوتش',15:'سطل وحجارة',
16:'عربية نقل',17:'بوابة التشوينة',18:'عدّ',19:'مكعب',20:'طوبة على زلط'}
