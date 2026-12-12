export const US_STATES=[['AL','Alabama'],['AK','Alaska'],['AZ','Arizona'],['AR','Arkansas'],['CA','California'],['CO','Colorado'],['CT','Connecticut'],['DE','Delaware'],['FL','Florida'],['GA','Georgia'],['HI','Hawaii'],['ID','Idaho'],['IL','Illinois'],['IN','Indiana'],['IA','Iowa'],['KS','Kansas'],['KY','Kentucky'],['LA','Louisiana'],['ME','Maine'],['MD','Maryland'],['MA','Massachusetts'],['MI','Michigan'],['MN','Minnesota'],['MS','Mississippi'],['MO','Missouri'],['MT','Montana'],['NE','Nebraska'],['NV','Nevada'],['NH','New Hampshire'],['NJ','New Jersey'],['NM','New Mexico'],['NY','New York'],['NC','North Carolina'],['ND','North Dakota'],['OH','Ohio'],['OK','Oklahoma'],['OR','Oregon'],['PA','Pennsylvania'],['RI','Rhode Island'],['SC','South Carolina'],['SD','South Dakota'],['TN','Tennessee'],['TX','Texas'],['UT','Utah'],['VT','Vermont'],['VA','Virginia'],['WA','Washington'],['WV','West Virginia'],['WI','Wisconsin'],['WY','Wyoming']];
export function stateCode(v){const s=String(v??'').trim().toLowerCase();return US_STATES.find(([c,n])=>c.toLowerCase()===s||n.toLowerCase()===s)?.[0]??'';}
export function usCountry(v){return ['', 'us','usa','united states','united states of america'].includes(String(v??'').trim().toLowerCase());}
export function phoneDigits(v){const raw=String(v??'').trim();if(!raw)return '';if(!/^[+\d\s().-]+$/.test(raw))return null;let n=raw.replace(/\D/g,'');if(n.length===11&&n.startsWith('1'))n=n.slice(1);return n.length===10&&/^[2-9]\d{2}[2-9]\d{6}$/.test(n)?n:null;}
export function formatPhone(v){const n=phoneDigits(v);return n&&n.length===10?'('+n.slice(0,3)+') '+n.slice(3,6)+'-'+n.slice(6):String(v??'');}
export function phoneParts(v){const n=phoneDigits(v);return n&&n.length===10?[n.slice(0,3),n.slice(3)]:['',''];}
export function validateUSLocation(l){return l.country==='USA'&&!!stateCode(l.state)&&stateCode(l.state)===l.state&&(l.postal===''||/^\d{5}(-\d{4})?$/.test(l.postal))&&phoneDigits(l.phone)!==null;}

 // Format as the user types; do not silently discard extra digits or invalid characters.
export function formatPhoneInput(v){
 const raw=String(v??'');
 if(!/^[+\d\s().-]*$/.test(raw))return raw;
 let n=raw.replace(/\D/g,'');
 if(n.length===11&&n.startsWith('1'))n=n.slice(1);
 if(n.length>10)return raw;
 if(n.length<4)return n;
 return '('+n.slice(0,3)+') '+n.slice(3,6)+(n.length>6?'-'+n.slice(6):'');
}
