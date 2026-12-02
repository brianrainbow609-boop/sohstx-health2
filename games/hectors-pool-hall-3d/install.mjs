if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(()=>{
    document.querySelector('#offline').textContent='Ready to play offline.';
  }).catch(()=>{
    document.querySelector('#offline').textContent='Offline setup is unavailable in this browser.';
  });
}
window.addEventListener('beforeinstallprompt',event=>{
  event.preventDefault();
  const button=document.querySelector('#install');
  button.hidden=false;
  button.onclick=()=>{
    button.hidden=true;
    event.prompt().catch(()=>{});
  };
});
