const usd=c=>c==null?'Not confirmed':c/100;
const cell=v=>{let s=String(v??'');if(/^[\s]*[=+\-@]/.test(s)&&typeof v!=='number')s="'"+s;return '"'+s.replace(/"/g,'""')+'"'};
export function qualifierReport(e){
 const rows=[],add=(...r)=>rows.push(r),names=new Map(e.entries.map(p=>[p.id,p.name]));
 add('SCD City Singles Championship',e.stage==='finals'?'Final':'Qualifier #'+e.number);
 add('Date',e.date,'Venue',e.venue,'Host',e.host??'Unassigned','Status',e.status);
 add('Registered',e.registered,'Checked in',e.checked,'Finals slots',e.slots??'');
 add('Qualified players',...e.qualified.map(id=>names.get(id)));add();
 add('Financial reconciliation (USD)');
 if(e.ledger){const l=e.ledger;for(const [key,val] of [['Gross entries',l.gross],['Cash entries received',l.cash],['Coupon credits',l.credit],['Actual bar contribution',e.added],['Nominal SCD cut',l.nominalCut],['Payout total',l.prizes],['Rounding reserve',l.rounding],['Net SCD contribution (negative = reimbursement)',l.net],['Amount to remit',l.remit],['Director reimbursement due',l.reimbursement],['Director advance recorded',l.advanced]])add(key,usd(val));add('Coupons redeemed',l.coupons,'Treasury settlement',l.net===0?'Not required':l.treasurySettled?'Confirmed':'Pending');}
 else {add('Sponsor receipts',usd(e.added),'Trophy cost',usd(e.finalTrophy));}
 add();add('Rank','Player','Prize (USD)','Paid','Qualified');
 for(const a of e.awards)add(a.rank,names.get(a.id),usd(a.cents),a.paid?'Yes':'No',e.qualified.includes(a.id)?'Yes':'No');
 add();add('Entrant','NEXUS ID','Check-in','Entry status','Coupon note');
 for(const p of e.entries)add(p.name,p.id,p.checked?'Yes':'No',e.stage==='finals'?'Free':!p.paid?'Unpaid':p.paymentMethod==='coupon'?'Coupon':'Cash',p.couponNote??'');
 add();add('Group','Player','Played','Wins','Losses','Legs won','Legs lost','H2H');
 for(const g of e.groups)for(const p of g.rows)add(g.id,p.name,p.played,p.wins,p.losses,p.legs,p.against,p.headToHead);
 add();add('Match ID','Phase','Round','Player A','Player B','501 winner','Cricket winner','301 winner','Outcome');
 for(const m of e.matches)add(m.id,m.phase==='groups'?m.group:m.stage,m.round,names.get(m.ids[0]),names.get(m.ids[1]),...Array.from({length:3},(_,i)=>names.get(m.legs[i])??''),m.result?.skip?'Not needed':m.result?.bye?'Bye':names.get(m.result?.winner)??'Pending');
 return '\uFEFF'+rows.map(r=>r.map(cell).join(',')).join('\r\n');
}
