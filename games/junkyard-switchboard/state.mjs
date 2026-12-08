export const initial=()=>({charge:0,wired:false,step:1});
export const isRunning=s=>s.wired&&s.charge>0;
export function act(s,a){
 if(a==='reset')return initial();
 if(a==='charge')return s.charge<10?{...s,charge:Math.min(10,s.charge+2)}:s;
 if(a==='conveyor'&&!s.wired&&s.charge>=4)return {...s,charge:s.charge-3,wired:true,step:2};
 if(a==='cycle'&&isRunning(s))return {...s,charge:s.charge-1};
 return s;
}
