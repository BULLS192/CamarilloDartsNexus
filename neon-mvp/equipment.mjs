// Suggested inventory vocabulary, not a restriction on previously saved or custom equipment.
export const equipmentChoices={
 type:['Bristle dartboard','Electronic dartboard cabinet','Electronic home dartboard','Other'],
 manufacturer:['Arachnid','Winmau','Target','Unicorn','One80','DARTSLIVE','PHOENIX','Other'],
 model:['Galaxy 3 (G3)','Galaxy 3 Plus (G3 Plus)','G3','Galaxy II','Blade 6','Blade 6 Triple Core','Aspar','Eclipse Pro','DARTSLIVE2','DARTSLIVE3','VSPHOENIX','Other'],
 platform:['BullShooter','DARTSLIVE','PHOENIX','DartConnect','NEXUS','Manual','Other']
};
export const customChoice='__nexus_custom_equipment__';
export function equipmentOptions(field,current=''){
 const choices=equipmentChoices[field];if(!choices)throw Error('Unknown equipment field');
 return [...new Set(['',...choices,...(current&&!choices.includes(current)?[current]:[]),customChoice])];
}
export function equipmentValue(selected,custom,max,required=false){
 const value=String(selected===customChoice?custom:selected??'').trim();
 if(value.length>max||required&&!value||value===customChoice)throw Error('Enter a valid equipment value.');
 return value;
}
