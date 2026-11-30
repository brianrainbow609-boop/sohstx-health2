import test from 'node:test';
import assert from 'node:assert/strict';
import {validateBackup} from './backup.mjs';

const record={
    id:'synthetic-backup',
    module:'vitals',
    date:'2026-11-29T12:00:00Z',
    values:{pulse:75}
};

const backup={
    schema:'sohstx-health-modules-v1',
    records:[record]
};

test('valid backup accepted',()=>{
    assert.equal(validateBackup(backup,'vitals').length,1);
});

test('unknown schema rejected',()=>{
    assert.throws(()=>validateBackup({...backup,schema:'unknown'}));
});

test('duplicate IDs rejected',()=>{
    assert.throws(()=>validateBackup({
        ...backup,records:[record,record]
    }));
});

test('cross-module import rejected',()=>{
    assert.throws(()=>validateBackup(backup,'sleep'));
});

test('invalid measurements rejected',()=>{
    assert.throws(()=>validateBackup({
        ...backup,records:[{...record,values:{pulse:-1}}]
    }));
});

test('oversized backup rejected',()=>{
    assert.throws(()=>validateBackup({
        ...backup,records:Array(10001).fill(record)
    }));
});

test('empty backup accepted',()=>{
    assert.deepEqual(validateBackup({
        ...backup,records:[]
    }),[]);
});
