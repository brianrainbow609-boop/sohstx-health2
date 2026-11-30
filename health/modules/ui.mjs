import {modules,validateRecord} from './model.mjs';
import {saveRecord,listRecords,deleteRecord,exportRecords} from './storage.mjs';

const module = new URLSearchParams(location.search).get('module');
const config = Object.hasOwn(modules,module) ? modules[module] : null;
const $ = id => document.getElementById(id);

const labels = {
    systolic:'Systolic (mmHg)',
    diastolic:'Diastolic (mmHg)',
    pulse:'Pulse (bpm)',
    weightLb:'Weight (lb)',
    steps:'Steps',
    minutes:'Activity minutes',
    calories:'Calories (kcal)',
    proteinG:'Protein (g)',
    carbsG:'Carbohydrates (g)',
    fatG:'Fat (g)',
    fiberG:'Fiber (g)',
    hours:'Sleep hours',
    quality:'Sleep quality (1-5)',
    mood:'Mood (1-5)',
    energy:'Energy (1-5)',
    stress:'Stress (1-5)'
};

function status(message){
    $('status').textContent=message;
}

function localNow(){
    const now=new Date();
    return new Date(now.getTime()-now.getTimezoneOffset()*60000)
        .toISOString().slice(0,16);
}

async function render(){
    const records=await listRecords(module);
    records.sort((a,b)=>b.date.localeCompare(a.date));
    $('records').replaceChildren();

    for(const record of records){
        const article=document.createElement('article');
        article.className='utility-card';

        const heading=document.createElement('h3');
        heading.textContent=new Date(record.date).toLocaleString();

        const values=document.createElement('p');
        values.textContent=Object.entries(record.values)
            .map(([key,value])=>`${labels[key] ?? key}: ${value}`)
            .join(' | ');

        const notes=document.createElement('p');
        notes.textContent=record.notes;

        const remove=document.createElement('button');
        remove.type='button';
        remove.textContent='Delete record';

        remove.onclick=async()=>{
            if(!confirm('Delete this record?'))return;
            try{
                await deleteRecord(record.id);
                await render();
                status('Record deleted.');
            }catch{
                status('Deletion failed.');
            }
        };

        article.append(heading,values,notes,remove);
        $('records').append(article);
    }

    $('count').textContent=`${records.length} records`;
}

async function init(){
    if(!config){
        $('entry').hidden=true;
        status('Select a health module from the Health Hub.');
        return;
    }

    document.title=`${config.title} | SohStx Health`;
    $('title').textContent=config.title;
    $('date').value=localNow();

    for(const [key,[min,max]] of Object.entries(config.fields)){
        const label=document.createElement('label');
        label.textContent=labels[key] ?? key;

        const input=document.createElement('input');
        input.type='number';
        input.name=key;
        input.min=min;
        input.max=max;
        input.step='any';

        label.append(input);
        $('fields').append(label);
    }

    $('entry').onsubmit=async event=>{
        event.preventDefault();

        const button=$('save');
        button.disabled=true;

        try{
            const values={};

            for(const input of $('fields').querySelectorAll('input')){
                if(input.value!=='')
                    values[input.name]=input.valueAsNumber;
            }

            const record=validateRecord({
                id:crypto.randomUUID(),
                module,
                date:new Date($('date').value).toISOString(),
                values,
                notes:$('notes').value
            });

            await saveRecord(record);
            $('entry').reset();
            $('date').value=localNow();
            await render();
            status('Record saved on this device.');
        }catch(error){
            status(error.message || 'Unable to save record.');
        }finally{
            button.disabled=false;
        }
    };


    $('import').onclick=()=>$('import-file').click();

    $('import-file').onchange=async event=>{
        const file=event.target.files?.[0];
        if(!file)return;

        try{
            if(file.size>10*1024*1024)
                throw Error('Backup exceeds 10 MB');


            let payload=JSON.parse(await file.text());
            let legacySkipped=0;

            if(payload?.format==='sohstx-health'){
                const {convertLegacyBackup}=await import('./legacy.mjs');
                payload=await convertLegacyBackup(payload,module);
                legacySkipped=payload.skipped;
            }

            const {validateBackup}=await import('./backup.mjs');
            const records=validateBackup(payload,module);

            if(!confirm('Import '+records.length+
                ' records? Existing IDs will be preserved.'))return;

            const {importRecords}=await import('./storage.mjs');
            const result=await importRecords(payload,module);

            await render();
            status(result.added+' imported; '+
                result.skipped+' existing records skipped; '+legacySkipped+' incompatible source records skipped.');
        }catch(error){
            status(error.message||'Import failed.');
        }finally{
            event.target.value='';
        }
    };

    $('export').onclick=async()=>{
        try{
            const data=await exportRecords();
            data.records=data.records.filter(r=>r.module===module);

            const url=URL.createObjectURL(new Blob(
                [JSON.stringify(data,null,2)],
                {type:'application/json'}
            ));

            const link=document.createElement('a');
            link.href=url;
            link.download=`sohstx-${module}-export.json`;
            link.click();
            setTimeout(()=>URL.revokeObjectURL(url),1000);
            status('Export created. Keep it private.');
        }catch{
            status('Export failed.');
        }
    };

    await render();
}

init().catch(()=>status('Device storage unavailable.'));
