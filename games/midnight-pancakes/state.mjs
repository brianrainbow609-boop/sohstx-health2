export const start=()=>({cakes:0,coins:0,burner:false,served:0});
export const turn=(s,action,visible=true)=>{
 if(action==='flip')return {...s,cakes:s.cakes+1};
 if(action==='serve'&&s.cakes>=5)return {...s,cakes:s.cakes-5,coins:s.coins+1,served:s.served+1};
 if(action==='buy'&&!s.burner&&s.coins>=1)return {...s,coins:s.coins-1,burner:true};
 if(action==='auto'&&visible&&s.burner)return {...s,cakes:s.cakes+1};
 return s;
};