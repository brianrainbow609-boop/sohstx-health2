import {validateRecord} from './model.mjs';

const mappings={
    nutrition:{
        foodCal:'calories',
        foodProtein:'proteinG',
        foodFat:'fatG'
    },
    activity:{
        exerciseMins:'minutes'
    }
};

export async function convertLegacyBackup(payload,module){
    if(payload?.format!=='sohstx-health' ||
       payload.version!==1 ||
       !Array.isArray(payload.records))
        throw Error('Unsupported Personal backup');

    if(payload.records.length>10000)
        throw Error('Backup exceeds record limit');

    if(!Object.hasOwn(mappings,module))
        throw Error('No compatible legacy measurements for this module');

    const records=[];
    const ids=new Set();
    let skipped=0;

    for(const source of payload.records){
        if(!source?.raw ||
           typeof source.id!=='string' ||
           !source.id){
            skipped++;
            continue;
        }

        const values={};

        for(const [legacy,current] of Object.entries(mappings[module])){
            const raw=source.raw[legacy];

            if(raw===null || raw===undefined ||
               !['number','string'].includes(typeof raw) ||
               String(raw).trim()==='')
                continue;

            const value=Number(raw);
            if(Number.isFinite(value))
                values[current]=value;
        }

        if(!Object.keys(values).length){
            skipped++;
            continue;
        }

        const digest=await crypto.subtle.digest(
            'SHA-256',
            new TextEncoder().encode(
                JSON.stringify([module,source.id])
            )
        );

        const hash=Array.from(new Uint8Array(digest),
            byte=>byte.toString(16).padStart(2,'0')).join('');

        const id='legacy:'+hash;

        if(ids.has(id)){
            skipped++;
            continue;
        }

        try{
            const record=validateRecord({
                id,
                module,
                date:source.date,
                values,
                notes:'Imported from Personal backup'
            });

            records.push(record);
            ids.add(id);
        }catch{
            skipped++;
        }
    }

    return {
        schema:'sohstx-health-modules-v1',
        records,
        skipped
    };
}
