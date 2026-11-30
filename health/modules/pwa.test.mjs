import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ids=['vitals','activity','nutrition','sleep','wellness'];

for(const id of ids){
    test(id+' manifest and assets',()=>{
        const manifest=JSON.parse(fs.readFileSync(
            new URL(`./${id}.webmanifest`,import.meta.url),'utf8'
        ));

        assert.equal(manifest.id,`/health/modules/?module=${id}`);
        assert.equal(manifest.start_url,manifest.id);
        assert.equal(manifest.scope,'/health/modules/');
        assert.equal(manifest.display,'standalone');

        for(const icon of manifest.icons){
            assert.ok(fs.existsSync(new URL(icon.src,import.meta.url)));
        }
    });
}

test('service worker cache namespace is isolated',()=>{
    const source=fs.readFileSync(
        new URL('./sw.js',import.meta.url),'utf8'
    );

    assert.ok(source.includes(
        "key.startsWith('sohstx-health-modules-')"
    ));
});
