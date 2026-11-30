import test from 'node:test';
import assert from 'node:assert/strict';
import {modules,validateRecord} from './model.mjs';

const base={
    id:'synthetic-test',
    module:'vitals',
    date:'2026-11-29T12:00:00Z',
    values:{pulse:75}
};

test('five supported modules',()=>{
    assert.equal(Object.keys(modules).length,5);
});

for(const [module,config] of Object.entries(modules)){
    test(module+' accepts valid measurements',()=>{
        const values=Object.fromEntries(
            Object.entries(config.fields).map(
                ([key,[min,max]])=>[key,(min+max)/2]
            )
        );
        assert.deepEqual(
            validateRecord({...base,module,values}).values,
            values
        );
    });
}

test('invalid measurements rejected',()=>{
    for(const pulse of [-1,Infinity,NaN,'75',301]){
        assert.throws(()=>validateRecord({...base,values:{pulse}}));
    }
});

test('unknown modules rejected',()=>{
    assert.throws(()=>validateRecord({...base,module:'unknown'}));
});

test('unknown fields rejected',()=>{
    assert.throws(()=>validateRecord({...base,values:{unknown:1}}));
});

test('invalid dates rejected',()=>{
    assert.throws(()=>validateRecord({...base,date:'invalid'}));
});

test('empty measurements rejected',()=>{
    assert.throws(()=>validateRecord({...base,values:{}}));
});

test('notes length bounded',()=>{
    assert.throws(()=>validateRecord({...base,notes:'x'.repeat(2001)}));
});
