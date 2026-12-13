(() => {
  const video = document.getElementById("login-story-video");
  if (!video) return;
  video.loop = false;

  const playlist = [
    "/static/video/login/login-story-1.mp4",
    "/static/video/login/login-story-2.mp4",
    "/static/video/login/login-story-3.mp4"
  ];
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const failedClips = new Set();
  let clipIndex = 0;

  function playCurrentClip() {
    if (reducedMotion.matches || document.hidden || video.hidden) {
      video.pause();
      return;
    }

    const clipUrl = playlist[clipIndex];
    if (video.dataset.activeClip !== clipUrl) {
      video.dataset.activeClip = clipUrl;
      video.src = clipUrl;
      video.load();
    }

    const playback = video.play();
    if (playback && typeof playback.catch === "function") {
      playback.catch(error => {
        if (error.name === "NotAllowedError") {
          console.info("La reproducción automática está bloqueada; se muestra la imagen de respaldo.");
        } else {
          console.warn("No se pudo reproducir el video de bienvenida.", error);
        }
      });
    }
  }

  function advanceClip(skipFailed = false) {
    let attempts = 0;
    do {
      clipIndex = (clipIndex + 1) % playlist.length;
      attempts += 1;
    } while (skipFailed && failedClips.has(clipIndex) && attempts < playlist.length);

    if (failedClips.size === playlist.length) {
      video.pause();
      video.hidden = true;
      console.warn("No se pudo cargar ningún video de bienvenida; se conserva el póster.");
      return;
    }

    playCurrentClip();
  }

  video.addEventListener("ended", () => advanceClip());
  video.addEventListener("error", () => {
    failedClips.add(clipIndex);
    console.warn(`No se pudo cargar el video de bienvenida ${clipIndex + 1}.`);
    advanceClip(true);
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) video.pause();
    else playCurrentClip();
  });

  reducedMotion.addEventListener("change", () => {
    if (reducedMotion.matches) video.pause();
    else playCurrentClip();
  });

  playCurrentClip();
})();
