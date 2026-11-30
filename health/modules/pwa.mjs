const module=new URLSearchParams(location.search).get('module');
const allowed=['vitals','activity','nutrition','sleep','wellness'];
const button=document.getElementById('install-app');

if(allowed.includes(module)){
    const manifest=document.createElement('link');
    manifest.rel='manifest';
    manifest.href=`./${module}.webmanifest`;
    document.head.append(manifest);

    let prompt;

    window.addEventListener('beforeinstallprompt',event=>{
        event.preventDefault();
        prompt=event;
        button.hidden=false;
    });

    button.onclick=async()=>{
        if(!prompt)return;
        await prompt.prompt();
        await prompt.userChoice;
        prompt=null;
        button.hidden=true;
    };

    window.addEventListener('appinstalled',()=>{
        button.hidden=true;
    });

    if('serviceWorker' in navigator){
        navigator.serviceWorker.register('./sw.js',{
            scope:'/health/modules/'
        }).catch(error=>{
            console.warn('Offline setup failed:',error.message);
        });
    }
}
