import test from 'node:test';
import assert from 'node:assert/strict';
import {convertLegacyBackup} from './legacy.mjs';

const record={
    id:'synthetic-legacy',
    date:'2026-11-29T12:00:00Z',
    raw:{
        foodCal:'250',
        foodProtein:'30',
        foodFat:'5',
        exerciseMins:'20',
        bgl:'110',
        doseUnits:'25'
    }
};

const backup={
    format:'sohstx-health',
    version:1,
    records:[record]
};

test('nutrition measurements mapped',async()=>{
    const result=await convertLegacyBackup(backup,'nutrition');

    assert.deepEqual(result.records[0].values,{
        calories:250,
        proteinG:30,
        fatG:5
    });
});

test('activity duration mapped',async()=>{
    const result=await convertLegacyBackup(backup,'activity');
    assert.deepEqual(result.records[0].values,{minutes:20});
});

test('glucose and insulin are not converted',async()=>{
    const result=await convertLegacyBackup({
        ...backup,
        records:[{...record,raw:{bgl:110,doseUnits:25}}]
    },'nutrition');

    assert.equal(result.records.length,0);
});

test('stable identifiers prevent duplicate restoration',async()=>{
    const a=await convertLegacyBackup(backup,'nutrition');
    const b=await convertLegacyBackup(backup,'nutrition');
    assert.equal(a.records[0].id,b.records[0].id);
});

test('duplicate source IDs skipped',async()=>{
    const result=await convertLegacyBackup({
        ...backup,records:[record,record]
    },'nutrition');

    assert.equal(result.records.length,1);
    assert.equal(result.skipped,1);
});

test('unsupported modules rejected',async()=>{
    await assert.rejects(convertLegacyBackup(backup,'vitals'));
});

test('unsupported backup version rejected',async()=>{
    await assert.rejects(convertLegacyBackup({
        ...backup,version:2
    },'nutrition'));
});

test('invalid measurements skipped',async()=>{
    const result=await convertLegacyBackup({
        ...backup,
        records:[{...record,raw:{foodCal:-1}}]
    },'nutrition');

    assert.equal(result.records.length,0);
});
