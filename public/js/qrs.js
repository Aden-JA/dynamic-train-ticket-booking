// QR Code Generation and Printable Passes Client Script
let currentBaseUrl = window.location.origin;
let seatsData = [];
let lastQrStateStr = "";

document.addEventListener("DOMContentLoaded", async () => {
  await detectNetworkIp();
  await loadSeats();
  setInterval(loadSeats, 1500); // Poll seat status updates
});

// Detect network IP from backend
async function detectNetworkIp() {
  try {
    const res = await fetch("/api/network-ip");
    if (res.ok) {
      const data = await res.json();
      const ipContainer = document.getElementById("ipSuggestions");
      
      // If we got IP addresses, offer them as one-click suggestions
      if (data.ips && data.ips.length > 0) {
        // Prefer Wi-Fi / Ethernet
        const wifi = data.ips.find(i => i.name.toLowerCase().includes("wi-fi") || i.name.toLowerCase().includes("wireless")) || data.ips[0];
        currentBaseUrl = `http://${wifi.address}:${data.port}`;
        
        if (ipContainer) {
          ipContainer.innerHTML = data.ips.map(ip => `
            <button onclick="setBaseUrl('http://${ip.address}:${data.port}')" class="px-2.5 py-1 text-xs rounded bg-slate-800 hover:bg-slate-700 text-blue-300 border border-slate-700 font-mono transition">
              Use ${ip.name}: ${ip.address}
            </button>
          `).join("") + `
            <button onclick="setBaseUrl('${window.location.origin}')" class="px-2.5 py-1 text-xs rounded bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 font-mono transition">
              Use Localhost
            </button>
          `;
        }
      }
    }
  } catch (e) {
    console.warn("Could not fetch network IP:", e);
  }

  const input = document.getElementById("baseUrlInput");
  if (input) {
    input.value = currentBaseUrl;
  }
}

function setBaseUrl(url) {
  currentBaseUrl = url;
  lastQrStateStr = ""; // Force re-render
  const input = document.getElementById("baseUrlInput");
  if (input) input.value = url;
  renderQrCards();
}

function handleBaseUrlChange(val) {
  currentBaseUrl = val.trim();
  lastQrStateStr = ""; // Force re-render
  renderQrCards();
}

function refreshQrCodes() {
  const input = document.getElementById("baseUrlInput");
  if (input) currentBaseUrl = input.value.trim();
  lastQrStateStr = ""; // Force re-render
  renderQrCards();
}

// Fetch seats manifest with change-detection to prevent DOM flickering
async function loadSeats() {
  try {
    const res = await fetch("/api/seats");
    if (!res.ok) return;
    const data = await res.json();
    if (data.success) {
      const stateStr = JSON.stringify({
        url: currentBaseUrl,
        seats: data.seats.map(s => ({ id: s.id, status: s.status, pin: s.pin, p: s.passenger.name }))
      });

      if (stateStr !== lastQrStateStr) {
        lastQrStateStr = stateStr;
        seatsData = data.seats;
        renderQrCards();
      }
    }
  } catch (e) {
    console.error("Error loading seats for QRs:", e);
  }
}

// Render the 5 QR cards
function renderQrCards() {
  const grid = document.getElementById("qrCardsGrid");
  if (!grid || seatsData.length === 0) return;

  grid.innerHTML = seatsData.map(seat => {
    const verifyUrl = `${currentBaseUrl}/verify/${seat.id}`;

    let statusBadge = "";
    if (seat.status === "Booked") {
      statusBadge = `<span class="badge-booked px-2 py-0.5 rounded text-xs font-bold">🟡 Booked</span>`;
    } else if (seat.status === "Warning") {
      statusBadge = `<span class="badge-warning px-2 py-0.5 rounded text-xs font-bold animate-pulse">🟠 Warning (${seat.warningSecondsRemaining || 20}s)</span>`;
    } else if (seat.status === "Held") {
      statusBadge = `<span class="badge-held px-2 py-0.5 rounded text-xs font-bold">🔵 Held (1-Stop)</span>`;
    } else if (seat.status === "Confirmed") {
      statusBadge = `<span class="badge-confirmed px-2 py-0.5 rounded text-xs font-bold">🟢 Confirmed</span>`;
    } else {
      statusBadge = `<span class="badge-vacant px-2 py-0.5 rounded text-xs font-bold">🔴 Vacant</span>`;
    }

    return `
      <div class="ticket-pass glass-card rounded-2xl overflow-hidden border border-slate-700/80 shadow-xl flex flex-col justify-between">
        
        <!-- Ticket Header (Indian Railways Style) -->
        <div class="ticket-header bg-slate-900 border-b border-slate-800 p-4 flex justify-between items-center">
          <div class="flex items-center gap-2">
            <div class="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center font-bold text-white text-sm">
              IR
            </div>
            <div>
              <div class="font-bold text-sm text-white">INDIAN RAILWAYS E-TICKET</div>
              <div class="text-[10px] text-slate-400">Train #12607 • Lalbagh Superfast Express</div>
            </div>
          </div>
          <div>${statusBadge}</div>
        </div>

        <!-- Ticket Body with QR Code -->
        <div class="p-5 flex flex-col items-center text-center space-y-4">
          
          <!-- Seat Title -->
          <div class="w-full flex justify-between items-center pb-2 border-b border-slate-800/80">
            <div class="text-left">
              <span class="text-xs text-slate-400 block">SEAT / COACH</span>
              <span class="text-2xl font-black text-white">${seat.id}</span>
              <span class="text-xs text-slate-400 ml-1">Coach ${seat.coach} (${seat.seatType})</span>
            </div>
            <div class="text-right">
              <span class="text-xs text-slate-400 block">PNR NUMBER</span>
              <span class="text-xs font-mono font-bold text-blue-400">${seat.passenger.pnr}</span>
            </div>
          </div>

          <!-- QR Code Container -->
          <div class="p-3 bg-white rounded-xl shadow-lg inline-block border-2 border-slate-200">
            <div id="qr-container-${seat.id}" class="w-[200px] h-[200px] flex items-center justify-center">
              <span class="text-xs text-slate-500 animate-pulse">Generating QR...</span>
            </div>
          </div>

          <!-- Ticket Verification PIN Display -->
          <div class="w-full bg-slate-950 p-3 rounded-xl border border-slate-800 text-left">
            <div class="flex justify-between items-center">
              <div>
                <span class="text-[10px] uppercase font-bold text-slate-400 tracking-wider block">PASSENGER NAME</span>
                <span class="text-xs font-bold text-slate-200">${seat.passenger.name} (${seat.passenger.gender}, ${seat.passenger.age})</span>
              </div>
              <div class="text-right">
                <span class="text-[10px] uppercase font-bold text-amber-400 tracking-wider block">TICKET 4-DIGIT PIN</span>
                <span class="font-mono text-lg font-black text-amber-400 tracking-widest bg-amber-950/60 px-2 py-0.5 rounded border border-amber-800/60">${seat.pin}</span>
              </div>
            </div>

            <div class="mt-2 text-[10px] text-slate-400 pt-2 border-t border-slate-800/60 flex justify-between">
              <span>Origin: MAS (Chennai)</span>
              <span>Dest: SBC (Bengaluru)</span>
            </div>
          </div>

          <!-- Dynamic Verification URL link -->
          <div class="w-full text-left space-y-1">
            <div class="text-[10px] text-slate-500 font-mono break-all bg-slate-900 p-2 rounded border border-slate-800">
              <span class="text-slate-400 font-semibold block mb-0.5">Target Verification URL:</span>
              <a href="${verifyUrl}" target="_blank" class="text-blue-400 hover:underline">${verifyUrl}</a>
            </div>
          </div>

        </div>

        <!-- Card Footer -->
        <div class="p-4 bg-slate-900/60 border-t border-slate-800 flex items-center justify-between no-print gap-2">
          <a href="/verify/${seat.id}" target="_blank" class="flex-1 py-2 px-3 text-xs font-semibold text-center rounded-lg bg-blue-600 hover:bg-blue-500 text-white transition flex items-center justify-center gap-1.5">
            <i data-lucide="external-link" class="w-3.5 h-3.5"></i>
            <span>Test Verify on Laptop</span>
          </a>
          <button onclick="copyUrl('${verifyUrl}')" class="py-2 px-3 text-xs font-semibold rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition" title="Copy URL">
            <i data-lucide="copy" class="w-3.5 h-3.5"></i>
          </button>
        </div>

      </div>
    `;
  }).join("");

  // Re-generate QR Codes for each seat
  seatsData.forEach(seat => {
    const targetUrl = `${currentBaseUrl}/verify/${seat.id}`;
    renderSingleQr(seat.id, targetUrl);
  });

  if (window.lucide) lucide.createIcons();
}

// Generate single QR code using library or backend API fallback
async function renderSingleQr(seatId, url) {
  const container = document.getElementById(`qr-container-${seatId}`);
  if (!container) return;

  container.innerHTML = "";

  // 1. Try client-side QRCode library
  if (typeof QRCode !== "undefined") {
    try {
      new QRCode(container, {
        text: url,
        width: 190,
        height: 190,
        colorDark: "#0f172a",
        colorLight: "#ffffff",
        correctLevel: QRCode.CorrectLevel.H
      });
      return;
    } catch (err) {
      console.warn("Client QRCode failed, falling back to backend API:", err);
    }
  }

  // 2. Fallback to backend API /api/qr-data/:seatId
  try {
    const host = currentBaseUrl.replace(/^https?:\/\//, "");
    const res = await fetch(`/api/qr-data/${seatId}?host=${encodeURIComponent(host)}`);
    if (res.ok) {
      const data = await res.json();
      container.innerHTML = `<img src="${data.qrDataUrl}" alt="QR Code for ${seatId}" class="w-[190px] h-[190px] object-contain" />`;
      return;
    }
  } catch (apiErr) {
    console.error("Backend QR API error:", apiErr);
  }

  // 3. Fallback to Google Chart QR API
  container.innerHTML = `<img src="https://api.qrserver.com/v1/create-qr-code/?size=190x190&data=${encodeURIComponent(url)}" alt="QR Code for ${seatId}" class="w-[190px] h-[190px] object-contain" />`;
}

function copyUrl(url) {
  navigator.clipboard.writeText(url).then(() => {
    alert("Copied Verification URL:\n" + url);
  }).catch(() => {
    prompt("Copy this verification URL:", url);
  });
}
