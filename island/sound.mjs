export function makeSound() {
  let context;
  return (cue,muted)=>{
    if (muted||!window.AudioContext) return;
    try {
      context ||= new AudioContext();
      if(context.state==='suspended') context.resume().catch(()=>{});
      const notes={gather:[392,523],build:[294,392,587],power:[262,349,523],beacon:[262,392,523,784]}[cue];
      notes.forEach((pitch,i)=>{
        const time=context.currentTime+i*.095;
        const oscillator=context.createOscillator(), gain=context.createGain();
        oscillator.type=i===0?'triangle':'sine';
        oscillator.frequency.value=pitch;
        gain.gain.setValueAtTime(.001,time);
        gain.gain.exponentialRampToValueAtTime(.065,time+.018);
        gain.gain.exponentialRampToValueAtTime(.001,time+.25);
        oscillator.connect(gain).connect(context.destination);
        oscillator.start(time);
        oscillator.stop(time+.26);
        oscillator.onended=()=>{oscillator.disconnect();gain.disconnect();};
      });
    } catch { /* Sound stays optional on devices without working Web Audio. */ }
  };
}
