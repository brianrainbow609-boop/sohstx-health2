export const modules = Object.freeze({
    vitals: {
        title: 'Vitals',
        fields: {
            systolic: [20,300],
            diastolic: [10,200],
            pulse: [10,300],
            weightLb: [1,1500]
        }
    },
    activity: {
        title: 'Activity',
        fields: {
            steps: [0,200000],
            minutes: [0,1440]
        }
    },
    nutrition: {
        title: 'Nutrition',
        fields: {
            calories: [0,30000],
            proteinG: [0,2000],
            carbsG: [0,5000],
            fatG: [0,3000],
            fiberG: [0,500]
        }
    },
    sleep: {
        title: 'Sleep',
        fields: {
            hours: [0,24],
            quality: [1,5]
        }
    },
    wellness: {
        title: 'Wellness',
        fields: {
            mood: [1,5],
            energy: [1,5],
            stress: [1,5]
        }
    }
});

export function validateRecord(record) {
    if (!record || !Object.hasOwn(modules,record.module))
        throw Error('Invalid module');

    if (typeof record.id !== 'string' ||
        !record.id || record.id.length > 100)
        throw Error('Invalid record ID');

    if (typeof record.date !== 'string' ||
        !Number.isFinite(Date.parse(record.date)))
        throw Error('Invalid date');

    const fields=modules[record.module].fields;
    const values={};

    for(const [key,value] of Object.entries(record.values ?? {})){
        if(!Object.hasOwn(fields,key))
            throw Error('Unknown measurement');

        const [min,max]=fields[key];

        if(typeof value!=='number' ||
           !Number.isFinite(value) ||
           value<min || value>max)
            throw Error('Invalid measurement: '+key);

        values[key]=value;
    }

    if(!Object.keys(values).length)
        throw Error('At least one measurement required');

    const notes=record.notes ?? '';

    if(typeof notes!=='string' || notes.length>2000)
        throw Error('Invalid notes');

    return {
        id:record.id,
        module:record.module,
        date:new Date(record.date).toISOString(),
        values,
        notes
    };
}
