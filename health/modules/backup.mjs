import {validateRecord} from './model.mjs';

export function validateBackup(payload,module){
    if(!payload ||
       payload.schema!=='sohstx-health-modules-v1' ||
       !Array.isArray(payload.records))
        throw Error('Unsupported backup format');

    if(payload.records.length>10000)
        throw Error('Backup exceeds record limit');

    const records=payload.records.map(validateRecord);
    const ids=new Set();

    for(const record of records){
        if(module && record.module!==module)
            throw Error('Backup contains another module');

        if(ids.has(record.id))
            throw Error('Duplicate record ID in backup');

        ids.add(record.id);
    }

    return records;
}
