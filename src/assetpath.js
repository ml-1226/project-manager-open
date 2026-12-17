// Excalidraw fonts are served from the app bundle (never from a CDN)
window.EXCALIDRAW_ASSET_PATH = location.protocol === "app:" ? "app://local/" : new URL("./", location.href).href;
