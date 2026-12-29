// Small original vector badges. No textures or model data are exported.
const paths={
 paw:'M7 15Q12 7 17 15Q23 24 13 21Q12 20 11 21Q1 24 7 15M2 9a2.4 3.4 0 1 0 4.8 0a2.4 3.4 0 1 0-4.8 0M7 5a2.3 3.3 0 1 0 4.6 0a2.3 3.3 0 1 0-4.6 0M13 5a2.3 3.3 0 1 0 4.6 0a2.3 3.3 0 1 0-4.6 0M18 9a2.3 3.3 0 1 0 4.6 0a2.3 3.3 0 1 0-4.6 0',
 flag:'M1 22L7 2H9L3 22ZM9 3H14L13 7H18L19 3H24L23 7H18L17 11H22L21 15H16L17 11H12L11 15H6L7 11H12L13 7H8Z',
 people:'M8 6a4 4 0 1 0 8 0a4 4 0 1 0-8 0M1 9a3 3 0 1 0 6 0a3 3 0 1 0-6 0M17 9a3 3 0 1 0 6 0a3 3 0 1 0-6 0M6 21V18a6 6 0 0 1 12 0V21ZM0 20V17Q0 12 6 13Q4 16 5 20ZM24 20V17Q24 12 18 13Q20 16 19 20Z',
 gear:'M9 1H15L16 4L19 5L22 5L24 10L21 12V14L23 17L20 21L17 20L15 21L14 24H9L8 21L6 20L3 21L0 17L2 14V11L0 9L3 4L6 5L8 4ZM8 12a4 4 0 1 0 8 0a4 4 0 1 0-8 0',
 eye:'M0 12Q12-5 24 12Q12 29 0 12M7 12a5 5 0 1 0 10 0a5 5 0 1 0-10 0M10 12a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
 power:'M10 1H19L14 9H20L5 24L10 14H4Z',
 mass:'M8 8A5 5 0 1 1 16 8H20L23 22H1L4 8ZM10 5a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
 speed:'M1 19A11 11 0 1 1 23 19H18A7 7 0 1 0 6 19ZM9 18L18 9L14 20Z',
 key:'M2 17L10 10A7 7 0 1 1 14 14L11 17H8V20H5V23H1ZM14 7a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
 server:'M2 3H22V11H2ZM5 6V8H8V6ZM2 13H22V21H2ZM5 16V18H8V16Z',
 plus:'M9 2H15V9H22V15H15V22H9V15H2V9H9Z',
 back:'M1 12L12 2V9H23V15H12V22Z'
};
export const icon=name=>`<svg class="toyIcon" aria-hidden="true" viewBox="0 0 24 24"><path fill="currentColor" fill-rule="evenodd" d="${paths[name]}"/></svg>`;

export function racerBadge(key){
 if(key==='pelican')return `<svg class="racerBadge" aria-hidden="true" viewBox="0 0 128 86">
 <ellipse cx="65" cy="77" rx="53" ry="6" fill="#132343" opacity=".5"/>
 <g stroke="#142943" stroke-width="6" fill="#193549"><circle cx="29" cy="63" r="16"/><circle cx="97" cy="63" r="16"/></g>
 <g fill="#b4f2e7" stroke="#ffd05c" stroke-width="3"><circle cx="29" cy="63" r="11"/><circle cx="97" cy="63" r="11"/></g>
 <path d="M29 63L49 40L68 63L29 63L58 45L85 45L68 63M85 45L97 63M82 44L88 37L96 37" fill="none" stroke="#00ae9d" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
 <path d="M43 40H61" stroke="#142943" stroke-width="6" stroke-linecap="round"/>
 <ellipse cx="62" cy="31" rx="19" ry="16" fill="#f9efdd" stroke="#142943" stroke-width="1.5"/>
 <path d="M43 26Q31 49 58 49L73 36L63 23Z" fill="#0ebeb1" stroke="#142943" stroke-width="1.5"/>
 <path d="M55 44L68 52L60 64" stroke="#ffd05c" stroke-width="7" stroke-linecap="round" fill="none"/>
 <path d="M73 32L95 37" stroke="#0ebeb1" stroke-width="8" stroke-linecap="round"/>
 <circle cx="81" cy="18" r="15" fill="#fff1dd" stroke="#173749" stroke-width="1.5"/>
 <path d="M66 16Q67 0 82 2Q94 2 97 16Z" fill="#0ebeb1" stroke="#173749" stroke-width="1.5"/>
 <path d="M85 22Q106 20 122 26Q108 39 86 31Z" fill="#ffb13f" stroke="#173749" stroke-width="1.5"/>
 <circle cx="88" cy="19" r="6" fill="#fff"/><circle cx="90" cy="19" r="3.5" fill="#143b60"/><circle cx="91" cy="18" r="1.3" fill="#fff"/>
 </svg>`;
 const colors={comet:['#ee1429','#ffcc14'],manta:['#087bff','#fff'],rose:['#ff55ab','#75f8ff'],ember:['#f5f3ff','#ff7214'],abyss:['#239555','#992fea'],star:['#ebf7ff','#12bde9']};
 const [body,trim]=colors[key]??['#dce1ea','#36455a'];
 const road=!Object.hasOwn(colors,key);
 const hatch=key==='polo2009';
 const wheel=x=>`<ellipse cx="${x}" cy="63" rx="10" ry="16" fill="#15182a"/><ellipse cx="${x+3}" cy="63" rx="5" ry="11" fill="#333648" stroke="${road?'silver':'#ffc42e'}" stroke-width="3"/>`;
 return `<svg class="racerBadge" aria-hidden="true" viewBox="0 0 128 86">
 <ellipse cx="64" cy="76" rx="58" ry="7" fill="#101124" opacity=".55"/>
 <g fill="${body}" stroke="#120d25" stroke-width="1.5">
 ${road?`<path d="M6 59V${hatch?"26L19 21":"40L30 22"}Q51 16 80 23L99 40L119 48L122 68L67 74L6 65Z"/><path fill="#243455" d="M${hatch?"10 40L14":"18 40L33"} 25H49L38 40ZM42 40L53 25H78L94 41Z"/><path fill="#242435" d="M65 55H105L99 67H70Z"/><path fill="white" d="M45 51L65 54V60L47 58ZM105 54L119 50V56L105 60Z"/>`:
 `<path fill="${key==='comet'?body:trim}" d="M5 30L97 24V34L7 39Z"/>
 ${key==='manta'||key==='abyss'?'<path d="M27 48L8 8L47 38Z"/>':''}<path d="M11 62Q11 37 36 39Q47 2 78 21L92 41Q116 32 122 64L114 72H26Z"/>
 <path fill="#192e58" d="M38 43Q45 1 77 23L89 45Z"/>
 <path fill="#ffbf87" d="M48 32L51 24L60 29L73 27L79 22L81 36Q81 53 61 48Q47 46 48 32Z"/>
 <circle cx="61" cy="35" r="3"/><circle cx="75" cy="34" r="3"/><ellipse cx="69" cy="42" rx="7" ry="4" fill="#ff896c"/>
 <path d="M24 58Q38 33 58 47L88 46Q103 40 113 66L85 77L34 72Z"/><path fill="${trim}" stroke="none" d="M56 47H67L84 67L78 70ZM84 46H93L88 65Z"/>
 <path fill="#192133" d="M54 60L73 69L108 62L99 74L61 75Z"/><path fill="white" d="M46 51L63 57L60 62L48 59ZM100 56L110 48L109 56L100 61Z"/>`}
 </g>${wheel(15)}${key==='star'?wheel(33):''}${wheel(key==='star'?52:42)}
 <path fill="none" stroke="white" opacity=".7" stroke-width="3" d="M20 45L47 47M47 29Q57 17 70 23"/>
 </svg>`;
}
