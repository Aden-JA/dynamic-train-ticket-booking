// Mobile PIN Verification Page Client Logic
let seatId = "S1";
let seatData = null;
let currentTrainStation = null;
let isSuccessConfirmed = false;

document.addEventListener("DOMContentLoaded", async () => {
  // Extract seatId from URL path (/verify/:seatId) or query param (?seat=S1)
  const pathParts = window.location.pathname.split("/").filter(Boolean);
  if (pathParts.length >= 2 && pathParts[0] === "verify") {
    seatId = pathParts[1].toUpperCase();
  } else {
    const urlParams = new URLSearchParams(window.location.search);
    seatId = (urlParams.get("seat") || "S1").toUpperCase();
  }

  // Setup PIN input auto-formatting & auto-submit
  const pinInput = document.getElementById("pinInput");
  if (pinInput) {
    pinInput.addEventListener("input", (e) => {
      // Keep only numbers and max 4 digits
      pinInput.value = pinInput.value.replace(/[^0-9]/g, "").slice(0, 4);
      
      // Auto-submit when 4 digits are entered!
      if (pinInput.value.length === 4) {
        document.getElementById("verifyForm").requestSubmit();
      }
    });
  }

  await loadSeatDetails();

  // Fast polling to sync live 20s warning countdown and seat transitions
  setInterval(async () => {
    if (!isSuccessConfirmed) {
      await loadSeatDetails();
    }
  }, 1200);
});

// Load seat details from backend
async function loadSeatDetails() {
  const loadingView = document.getElementById("loadingView");
  const formView = document.getElementById("formView");
  const alreadyConfirmedView = document.getElementById("alreadyConfirmedView");
  const vacantView = document.getElementById("vacantView");
  const successView = document.getElementById("successView");

  if (isSuccessConfirmed) return;

  try {
    const res = await fetch(`/api/seats/${seatId}`);
    if (!res.ok) {
      const err = await res.json();
      showError(err.message || `Seat ${seatId} not found.`);
      return;
    }

    const data = await res.json();
    seatData = data.seat;
    currentTrainStation = data.currentStation;

    if (loadingView) loadingView.classList.add("hidden");

    if (seatData.status === "Confirmed") {
      formView.classList.add("hidden");
      vacantView.classList.add("hidden");
      alreadyConfirmedView.classList.remove("hidden");
      document.getElementById("alreadyConfirmedMsg").textContent = 
        `Seat ${seatData.id} was already confirmed by ${seatData.passenger.name} at ${seatData.verifiedAt}.`;
    } else if (seatData.status === "Vacant") {
      formView.classList.add("hidden");
      alreadyConfirmedView.classList.add("hidden");
      vacantView.classList.remove("hidden");
    } else {
      // Status is Booked, Warning, or Held -> Show verification form with contextual banners
      vacantView.classList.add("hidden");
      alreadyConfirmedView.classList.add("hidden");
      formView.classList.remove("hidden");
      populateForm(seatData);
    }
  } catch (err) {
    console.error("Error loading seat details:", err);
    if (loadingView && !loadingView.classList.contains("hidden")) {
      loadingView.classList.add("hidden");
      showError("Could not connect to train server. Please check your connection.");
    }
  } finally {
    if (window.lucide) lucide.createIcons();
  }
}

// Populate form elements and contextual 20s warning or held alerts
function populateForm(seat) {
  document.getElementById("seatIdDisplay").textContent = seat.id;
  document.getElementById("promptSeatId").textContent = `Seat ${seat.id}`;
  document.getElementById("seatTypeDisplay").textContent = `Coach ${seat.coach} • ${seat.seatType}`;
  document.getElementById("passengerNameDisplay").textContent = seat.passenger.name;
  
  const hint = document.getElementById("hintPin");
  if (hint) {
    hint.textContent = seat.pin;
  }

  const statusPill = document.getElementById("seatStatusPill");
  const warningView = document.getElementById("warningDecisionView");
  const heldBanner = document.getElementById("heldBanner");

  if (seat.status === "Warning") {
    // 20-Second Decision Window Active
    if (statusPill) {
      statusPill.innerHTML = `
        <span class="badge-warning px-2.5 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1 shadow-sm">
          <i data-lucide="timer" class="w-3.5 h-3.5 animate-spin"></i>
          <span>Warning (${seat.warningSecondsRemaining || 20}s)</span>
        </span>
      `;
    }

    if (warningView) {
      warningView.classList.remove("hidden");
      const secElem = document.getElementById("warningSeconds");
      if (secElem) secElem.textContent = `${seat.warningSecondsRemaining || 20}s`;

      const warningStationElem = document.getElementById("warningStationName");
      if (warningStationElem) warningStationElem.textContent = seat.warningStation || "the departed station";

      const warningNextElem = document.getElementById("warningNextStationName");
      if (warningNextElem) warningNextElem.textContent = seat.heldForStation || (currentTrainStation ? currentTrainStation.name : "Next Stop");
    }

    if (heldBanner) heldBanner.classList.add("hidden");

  } else if (seat.status === "Held") {
    // 1-Station Break Active
    if (statusPill) {
      statusPill.innerHTML = `
        <span class="badge-held px-2.5 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1">
          <i data-lucide="shield-check" class="w-3.5 h-3.5"></i>
          <span>1-Station Hold Active</span>
        </span>
      `;
    }

    if (warningView) warningView.classList.add("hidden");

    if (heldBanner) {
      heldBanner.classList.remove("hidden");
      const heldStationElem = document.getElementById("heldStationName");
      if (heldStationElem) {
        heldStationElem.textContent = currentTrainStation ? currentTrainStation.name : "Next Station";
      }
    }

  } else {
    // Default Booked
    if (statusPill) {
      statusPill.innerHTML = `
        <span class="badge-booked px-2.5 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1">
          🟡 Pending Verification
        </span>
      `;
    }

    if (warningView) warningView.classList.add("hidden");
    if (heldBanner) heldBanner.classList.add("hidden");
  }

  const pinInput = document.getElementById("pinInput");
  if (pinInput && document.activeElement !== pinInput && !pinInput.value) {
    pinInput.focus();
  }
}

// Submit 20-Second Warning Decision: 'next_station' or 'cancel'
async function submitDecision(decision) {
  try {
    const res = await fetch("/api/seat/decision", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ seatId, decision })
    });

    const data = await res.json();
    if (res.ok && data.success) {
      if (typeof playSuccessBeep === "function") playSuccessBeep();
      await loadSeatDetails();
    } else {
      alert(data.message || "Failed to submit decision.");
    }
  } catch (err) {
    alert("Network error submitting decision. Please try again.");
  }
}

// Submit PIN for verification
async function submitPin(event) {
  event.preventDefault();

  const pinInput = document.getElementById("pinInput");
  const pin = pinInput.value.trim();
  const errorAlert = document.getElementById("errorAlert");
  const errorMessage = document.getElementById("errorMessage");
  const btnSubmit = document.getElementById("btnSubmit");

  if (!pin || pin.length !== 4) {
    errorMessage.textContent = "Please enter a valid 4-digit numeric PIN.";
    errorAlert.classList.remove("hidden");
    return;
  }

  errorAlert.classList.add("hidden");
  btnSubmit.disabled = true;
  const origBtnContent = btnSubmit.innerHTML;
  btnSubmit.innerHTML = `<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i> <span>Verifying with Server...</span>`;
  if (window.lucide) lucide.createIcons();

  try {
    const res = await fetch("/api/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ seatId, pin })
    });

    const data = await res.json();

    if (res.ok && data.success) {
      // SUCCESS! Prominently mark SEAT TAKEN SUCCESSFULLY
      isSuccessConfirmed = true;
      if (typeof playSuccessBeep === "function") playSuccessBeep();
      
      document.getElementById("formView").classList.add("hidden");
      const successView = document.getElementById("successView");
      successView.classList.remove("hidden");

      document.getElementById("confirmedSeatDisplay").textContent = `${data.seat.id} (Coach ${data.seat.coach})`;
      document.getElementById("confirmedPassengerDisplay").textContent = data.seat.passenger.name;
      document.getElementById("confirmedTimeDisplay").textContent = data.seat.verifiedAt || "Just now";

      if (window.lucide) lucide.createIcons();
    } else {
      // Verification Failed
      if (typeof playAlertBuzz === "function") playAlertBuzz();
      pinInput.value = "";
      pinInput.focus();

      // Trigger shake animation on form
      const form = document.getElementById("formView");
      form.classList.remove("animate-shake");
      void form.offsetWidth; // Trigger reflow
      form.classList.add("animate-shake");

      errorMessage.textContent = data.message || "Invalid PIN. Try again.";
      errorAlert.classList.remove("hidden");
      if (window.lucide) lucide.createIcons();
    }
  } catch (err) {
    errorMessage.textContent = "Network error connecting to train server. Try again.";
    errorAlert.classList.remove("hidden");
  } finally {
    btnSubmit.disabled = false;
    btnSubmit.innerHTML = origBtnContent;
    if (window.lucide) lucide.createIcons();
  }
}

function showError(msg) {
  const loadingView = document.getElementById("loadingView");
  if (loadingView) {
    loadingView.innerHTML = `
      <div class="text-rose-400 font-bold mb-2">Error</div>
      <div class="text-xs text-slate-300 mb-4">${msg}</div>
      <a href="/" class="px-4 py-2 bg-slate-800 text-xs rounded-lg text-slate-200">Go to Train Lobby</a>
    `;
  }
}
