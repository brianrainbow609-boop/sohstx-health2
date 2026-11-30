import {validateRecord} from './model.mjs';

const DB='sohstx-health-modules-v1';
const STORE='records';

export function openStore(){
    return new Promise((resolve,reject)=>{
        const request=indexedDB.open(DB,1);

        request.onupgradeneeded=()=>{
            const store=request.result.createObjectStore(
                STORE,{keyPath:'id'});
            store.createIndex('module','module');
            store.createIndex('date','date');
        };

        request.onsuccess=()=>resolve(request.result);
        request.onerror=()=>reject(request.error);
        request.onblocked=()=>reject(Error('Database blocked'));
    });
}

async function transact(mode,operation){
    const db=await openStore();

    try{
        return await new Promise((resolve,reject)=>{
            const tx=db.transaction(STORE,mode);
            const request=operation(tx.objectStore(STORE));

            tx.oncomplete=()=>resolve(request?.result);
            tx.onerror=()=>reject(tx.error);
            tx.onabort=()=>reject(tx.error);
        });
    }finally{
        db.close();
    }
}

export const saveRecord=record=>
    transact('readwrite',store=>store.put(validateRecord(record)));

export const listRecords=module=>
    transact('readonly',store=>store.index('module').getAll(module));

export const deleteRecord=id=>
    transact('readwrite',store=>store.delete(id));

export const exportRecords=async()=>({
    schema:'sohstx-health-modules-v1',
    exportedAt:new Date().toISOString(),
    records:await transact('readonly',store=>store.getAll())
});

export const clearRecords=()=>
    transact('readwrite',store=>store.clear());


export async function importRecords(payload,module){
    const {validateBackup}=await import('./backup.mjs');
    const records=validateBackup(payload,module);
    const db=await openStore();

    try{
        return await new Promise((resolve,reject)=>{
            const tx=db.transaction(STORE,'readwrite');
            const store=tx.objectStore(STORE);
            let added=0,skipped=0;

            tx.oncomplete=()=>resolve({added,skipped});
            tx.onerror=()=>reject(tx.error);
            tx.onabort=()=>reject(tx.error||Error('Import aborted'));

            for(const record of records){
                const request=store.get(record.id);

                request.onsuccess=()=>{
                    if(request.result){
                        skipped++;
                    }else{
                        store.add(record);
                        added++;
                    }
                };
            }
        });
    }finally{
        db.close();
    }
}
