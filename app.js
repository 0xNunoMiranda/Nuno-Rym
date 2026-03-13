(() => {
  const photos = Array.isArray(window.PHOTOS) ? window.PHOTOS : [];
  const mainPhoto = document.getElementById("mainPhoto");
  const photoFrame = document.getElementById("photoFrame");
  const photoLoader = document.getElementById("photoLoader");
  const photoCaption = document.getElementById("photoCaption");
  const counter = document.getElementById("counter");
  const prevBtn = document.getElementById("prevBtn");
  const nextBtn = document.getElementById("nextBtn");
  const zoomBtn = document.getElementById("zoomBtn");
  const shareBtn = document.getElementById("shareBtn");
  const thumbStrip = document.getElementById("thumbStrip");
  const galleryHint = document.getElementById("galleryHint");

  const zoomModal = document.getElementById("zoomModal");
  const zoomPhoto = document.getElementById("zoomPhoto");
  const zoomStage = document.getElementById("zoomStage");
  const zoomCanvas = document.getElementById("zoomCanvas");
  const closeZoom = document.getElementById("closeZoom");
  const zoomIn = document.getElementById("zoomIn");
  const zoomOut = document.getElementById("zoomOut");
  const resetZoom = document.getElementById("resetZoom");

  if (!photos.length) {
    mainPhoto.alt = "No photos found";
    photoCaption.textContent = "No photos detected in assets/photos/desktop.";
    counter.textContent = "0 / 0";
    [prevBtn, nextBtn, zoomBtn, shareBtn].forEach((btn) => {
      btn.disabled = true;
      btn.style.opacity = "0.5";
      btn.style.cursor = "not-allowed";
    });
    return;
  }

  let index = 0;
  let zoom = 1;
  let offsetX = 0;
  let offsetY = 0;
  let isDragging = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let renderToken = 0;
  let lastVariant = null;
  const preloadCache = new Map();
  const mobileMedia = window.matchMedia("(max-width: 820px)");

  function labelFromName(name) {
    return name
      .replace(/\.[^.]+$/, "")
      .replace(/[_-]+/g, " ")
      .trim();
  }

  function currentVariant() {
    return mobileMedia.matches ? "mobile" : "desktop";
  }

  function getPhotoSource(photo, variant = currentVariant()) {
    return variant === "mobile" ? photo.mobile : photo.desktop;
  }

  function setLoadingState(isLoading) {
    photoFrame.classList.toggle("is-loading", isLoading);
    photoLoader.setAttribute("aria-hidden", String(!isLoading));
  }

  function getCurrentUrl() {
    const url = new URL(window.location.href);
    url.searchParams.set("photo", photos[index].file);
    return url.toString();
  }

  function preloadImage(src) {
    if (preloadCache.has(src)) {
      return preloadCache.get(src);
    }

    const promise = new Promise((resolve, reject) => {
      const img = new Image();
      img.decoding = "async";
      img.loading = "eager";
      img.onload = async () => {
        try {
          if (typeof img.decode === "function") {
            await img.decode();
          }
        } catch (_) {
          // Ignore decode failures and keep the loaded image.
        }
        resolve(src);
      };
      img.onerror = reject;
      img.src = encodeURI(src);
    });

    preloadCache.set(src, promise);
    return promise;
  }

  function warmNearbyImages(currentIndex) {
    const variant = currentVariant();
    [0, 1, -1, 2, -2].forEach((offset) => {
      const nextIndex = (currentIndex + offset + photos.length) % photos.length;
      preloadImage(getPhotoSource(photos[nextIndex], variant)).catch(() => {});
    });
  }

  async function render() {
    const photo = photos[index];
    const variant = currentVariant();
    const src = getPhotoSource(photo, variant);
    const currentToken = ++renderToken;

    setLoadingState(true);
    photoCaption.textContent = labelFromName(photo.file);
    counter.textContent = `${index + 1} / ${photos.length}`;
    galleryHint.textContent =
      variant === "mobile"
        ? `Viewing ${index + 1} of ${photos.length}. Mobile-optimized photos are active.`
        : `Viewing ${index + 1} of ${photos.length}. Full-size desktop photos are active.`;

    try {
      await preloadImage(src);
    } catch (_) {
      // Keep rendering attempt even if preload fails.
    }

    if (currentToken !== renderToken) {
      return;
    }

    mainPhoto.src = encodeURI(src);
    mainPhoto.alt = `Wedding photo ${index + 1}`;

    zoomPhoto.src = encodeURI(src);
    zoomPhoto.alt = `Zoomed wedding photo ${index + 1}`;
    setLoadingState(false);
    warmNearbyImages(index);
    lastVariant = variant;

    [...thumbStrip.children].forEach((btn, i) => {
      btn.classList.toggle("active", i === index);
      if (i === index) {
        btn.scrollIntoView({
          inline: "center",
          behavior: "smooth",
          block: "nearest",
        });
      }
    });
  }

  function buildThumbs() {
    const frag = document.createDocumentFragment();

    photos.forEach((photo, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.setAttribute("aria-label", `Open photo ${i + 1}`);
      btn.addEventListener("click", () => {
        index = i;
        void render();
      });

      const img = document.createElement("img");
      img.src = encodeURI(photo.thumb);
      img.alt = `Thumbnail ${i + 1}`;
      img.loading = "lazy";

      btn.appendChild(img);
      frag.appendChild(btn);
    });

    thumbStrip.appendChild(frag);
  }

  function next() {
    index = (index + 1) % photos.length;
    void render();
  }

  function prev() {
    index = (index - 1 + photos.length) % photos.length;
    void render();
  }

  function applyZoom() {
    zoomCanvas.style.transform = `translate(${offsetX}px, ${offsetY}px) scale(${zoom})`;
    zoomStage.classList.toggle("is-zoomable", zoom > 1);
  }

  function resetZoomState() {
    zoom = 1;
    offsetX = 0;
    offsetY = 0;
    applyZoom();
  }

  function openZoom() {
    resetZoomState();
    zoomModal.showModal();
  }

  function getZoomBounds() {
    const stageRect = zoomStage.getBoundingClientRect();
    const naturalWidth = zoomPhoto.naturalWidth || 0;
    const naturalHeight = zoomPhoto.naturalHeight || 0;

    if (
      !stageRect.width ||
      !stageRect.height ||
      !naturalWidth ||
      !naturalHeight
    ) {
      return { maxX: 0, maxY: 0 };
    }

    const fitScale = Math.min(
      (stageRect.width - 24) / naturalWidth,
      (stageRect.height - 24) / naturalHeight,
      1,
    );

    const baseWidth = naturalWidth * fitScale;
    const baseHeight = naturalHeight * fitScale;
    const scaledWidth = baseWidth * zoom;
    const scaledHeight = baseHeight * zoom;

    return {
      maxX: Math.max(0, (scaledWidth - stageRect.width) / 2),
      maxY: Math.max(0, (scaledHeight - stageRect.height) / 2),
    };
  }

  function clampOffsets() {
    const { maxX, maxY } = getZoomBounds();
    offsetX = Math.min(maxX, Math.max(-maxX, offsetX));
    offsetY = Math.min(maxY, Math.max(-maxY, offsetY));

    if (zoom <= 1) {
      offsetX = 0;
      offsetY = 0;
    }
  }

  prevBtn.addEventListener("click", prev);
  nextBtn.addEventListener("click", next);

  document.addEventListener("keydown", (event) => {
    if (event.key === "ArrowRight") next();
    if (event.key === "ArrowLeft") prev();
    if (event.key === "Escape" && zoomModal.open) zoomModal.close();
  });

  mobileMedia.addEventListener("change", () => {
    if (lastVariant !== currentVariant()) {
      void render();
    }
  });

  zoomBtn.addEventListener("click", openZoom);
  photoFrame.addEventListener("click", () => {
    if (!photoFrame.classList.contains("is-loading")) {
      openZoom();
    }
  });

  closeZoom.addEventListener("click", () => zoomModal.close());
  zoomModal.addEventListener("click", (event) => {
    if (event.target === zoomModal) {
      zoomModal.close();
    }
  });

  zoomIn.addEventListener("click", () => {
    zoom = Math.min(zoom + 0.25, 4);
    clampOffsets();
    applyZoom();
  });

  zoomOut.addEventListener("click", () => {
    zoom = Math.max(zoom - 0.25, 1);
    clampOffsets();
    applyZoom();
  });

  resetZoom.addEventListener("click", resetZoomState);

  zoomPhoto.addEventListener(
    "wheel",
    (event) => {
      if (!zoomModal.open) {
        return;
      }
      event.preventDefault();
      const direction = event.deltaY < 0 ? 0.15 : -0.15;
      zoom = Math.max(1, Math.min(4, zoom + direction));
      clampOffsets();
      applyZoom();
    },
    { passive: false },
  );

  zoomStage.addEventListener("pointerdown", (event) => {
    if (zoom <= 1) {
      return;
    }
    isDragging = true;
    dragStartX = event.clientX - offsetX;
    dragStartY = event.clientY - offsetY;
    zoomStage.classList.add("is-dragging");
    zoomStage.setPointerCapture(event.pointerId);
  });

  zoomStage.addEventListener("pointermove", (event) => {
    if (!isDragging) {
      return;
    }
    offsetX = event.clientX - dragStartX;
    offsetY = event.clientY - dragStartY;
    clampOffsets();
    applyZoom();
  });

  function endDrag(event) {
    if (!isDragging) {
      return;
    }
    isDragging = false;
    zoomStage.classList.remove("is-dragging");
    if (event && typeof zoomStage.releasePointerCapture === "function") {
      try {
        zoomStage.releasePointerCapture(event.pointerId);
      } catch (_) {
        // Ignore release failures.
      }
    }
  }

  zoomStage.addEventListener("pointerup", endDrag);
  zoomStage.addEventListener("pointercancel", endDrag);
  zoomStage.addEventListener("pointerleave", endDrag);
  zoomPhoto.addEventListener("dblclick", () => {
    if (zoom === 1) {
      zoom = 2;
    } else {
      zoom = 1;
      offsetX = 0;
      offsetY = 0;
    }
    clampOffsets();
    applyZoom();
  });
  window.addEventListener("resize", () => {
    if (zoomModal.open) {
      clampOffsets();
      applyZoom();
    }
  });

  shareBtn.addEventListener("click", async () => {
    const url = getCurrentUrl();
    const payload = {
      title: "Our Wedding Day",
      text: `Wedding moment ${index + 1}`,
      url,
    };

    try {
      if (navigator.share) {
        await navigator.share(payload);
        return;
      }

      await navigator.clipboard.writeText(url);
      shareBtn.textContent = "Link copied";
      setTimeout(() => {
        shareBtn.textContent = "Share";
      }, 1400);
    } catch (_) {
      window.prompt("Copy this photo link:", url);
    }
  });

  const requested = new URLSearchParams(window.location.search).get("photo");
  if (requested) {
    const idx = photos.findIndex((photo) => photo.file === requested);
    if (idx >= 0) {
      index = idx;
    }
  }

  buildThumbs();
  void render();
})();
