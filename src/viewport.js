// All input, overlays and cameras share one logical rectangle. Some phones keep
// reporting portrait dimensions (rotation lock, in-app browser or file viewer).
const frame = document.getElementById("playfield");
export const screenBox = { width: 0, height: 0, rotated: false, mobile: false };

export function measureScreen() {
  const w = Math.max(1, window.innerWidth);
  const h = Math.max(1, window.innerHeight);
  const mobile = document.documentElement.hasAttribute("data-phone") ||
    matchMedia("(pointer:coarse)").matches ||
    /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  const rotated = mobile && h > w;
  const width = rotated ? h : w;
  const height = rotated ? w : h;
  Object.assign(screenBox, { width, height, rotated, mobile });
  frame.classList.toggle("phone", mobile);
  frame.classList.toggle("sideways", rotated);
  frame.classList.toggle("compact", mobile && height <= 540);
  frame.classList.toggle("short", mobile && height <= 340);
  frame.classList.toggle("slim", mobile && width <= 685);
  frame.style.width = width + "px";
  frame.style.height = height + "px";
  frame.style.setProperty("--uw", width / 100 + "px");
  frame.style.setProperty("--uh", height / 100 + "px");
}
measureScreen();

export function gamePoint(e) {
  return screenBox.rotated
    ? { x: e.clientY, y: screenBox.height - e.clientX }
    : { x: e.clientX, y: e.clientY };
}

export async function preferLandscape() {
  if (!screenBox.mobile) return;
  try {
    await screen.orientation?.lock?.("landscape");
  } catch {
    // The layout remains horizontal even when a browser forbids native locks.
  }
}
