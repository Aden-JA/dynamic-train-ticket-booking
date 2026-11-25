// In-Browser Camera QR Scanner Logic using jsQR
let videoStream = null;
let isScanning = false;

document.addEventListener("DOMContentLoaded", () => {
  if (window.lucide) lucide.createIcons();
});

// Start camera stream
async function startCamera() {
  const video = document.getElementById("scannerVideo");
  const canvas = document.getElementById("scannerCanvas");
  const overlay = document.getElementById("cameraStatusOverlay");
  const statusText = document.getElementById("scanStatusText");

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "environment", width: { ideal: 640 }, height: { ideal: 640 } }
    });

    videoStream = stream;
    video.srcObject = stream;
    video.setAttribute("playsinline", true);
    await video.play();

    overlay.classList.add("hidden");
    statusText.textContent = "Scanning active... Point at a Seat QR Code";
    isScanning = true;
    requestAnimationFrame(tickScanner);
  } catch (err) {
    console.error("Camera access error:", err);
    document.getElementById("cameraStatusTitle").textContent = "Camera Access Unavailable";
    document.getElementById("cameraStatusText").textContent = 
      "Browser could not open camera (permission denied or no camera device found). You can use the Quick Seat Buttons below or your phone's native camera!";
    document.getElementById("btnStartCamera").classList.add("hidden");
  }
}

// Tick loop to decode QR from video frames
function tickScanner() {
  if (!isScanning) return;

  const video = document.getElementById("scannerVideo");
  const canvas = document.getElementById("scannerCanvas");
  const ctx = canvas.getContext("2d");

  if (video.readyState === video.HAVE_ENOUGH_DATA) {
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    if (typeof jsQR !== "undefined") {
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(imageData.data, imageData.width, imageData.height, {
        inversionAttempts: "dontInvert"
      });

      if (code && code.data) {
        handleQrDetected(code.data);
        return; // stop scanning
      }
    }
  }

  requestAnimationFrame(tickScanner);
}

// Handle detected QR payload
function handleQrDetected(qrData) {
  isScanning = false;
  if (videoStream) {
    videoStream.getTracks().forEach(track => track.stop());
  }

  const statusText = document.getElementById("scanStatusText");
  statusText.innerHTML = `<span class="text-emerald-400 font-bold">QR Detected! Redirecting to PIN Verification...</span>`;

  // Parse if it's a URL or direct Seat ID
  let targetUrl = qrData;
  if (qrData.startsWith("http://") || qrData.startsWith("https://")) {
    targetUrl = qrData;
  } else if (/^S[1-5]$/i.test(qrData.trim())) {
    targetUrl = `/verify/${qrData.trim().toUpperCase()}`;
  }

  // Audio / Vibrate feedback
  if (navigator.vibrate) {
    navigator.vibrate(200);
  }

  setTimeout(() => {
    window.location.href = targetUrl;
  }, 600);
}

// Quick Simulator Button
function simulateScanSeat(seatId) {
  window.location.href = `/verify/${seatId}`;
}
