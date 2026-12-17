(() => {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return;

  const button = document.getElementById('music-control');
  const track = new URL('audio/clair-de-lune.mp3', document.currentScript.src);
  let context;
  let source;

  function updateButton() {
    if (button.disabled) return;
    const playing = Boolean(source && context.state === 'running');
    button.setAttribute('aria-pressed', String(playing));
    button.textContent = playing ? 'Music on' : 'Music off';
  }

  button.hidden = false;
  button.addEventListener('click', async () => {
    button.disabled = true;
    let failed = false;
    try {
      if (source && context.state === 'running') {
        await context.suspend();
      } else {
        if (!context) {
          context = new AudioContext();
          context.addEventListener('statechange', updateButton);
        }
        await context.resume();
        if (!source) {
          button.textContent = 'Loading music…';
          const response = await fetch(track);
          if (!response.ok) throw new Error('Music download failed');
          const buffer = await context.decodeAudioData(await response.arrayBuffer());
          const gain = context.createGain();
          gain.gain.value = 0.4;
          gain.connect(context.destination);
          const trackSource = context.createBufferSource();
          trackSource.buffer = buffer;
          trackSource.loop = true;
          // The last two seconds crossfade into the first two seconds.
          trackSource.loopStart = 2;
          trackSource.connect(gain);
          trackSource.start();
          source = trackSource;
        }
      }
    } catch {
      failed = true;
      if (!source && context?.state === 'running') await context.suspend().catch(() => {});
    } finally {
      button.disabled = false;
      updateButton();
      if (failed) button.textContent = 'Retry music';
    }
  });
})();
