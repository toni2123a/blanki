async function fetchJson(url, options) {
  const response = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options?.headers || {})
    }
  });

  let payload = {};
  try {
    payload = await response.json();
  } catch {
    payload = {};
  }

  if (!response.ok) {
    const message = payload?.error || "Anfrage fehlgeschlagen.";
    throw new Error(message);
  }

  return payload;
}

function formatDate(dateValue) {
  if (!dateValue) {
    return "-";
  }
  try {
    return new Date(dateValue).toLocaleDateString("de-DE");
  } catch {
    return dateValue;
  }
}

function renderStatusChip(status) {
  const normalized = String(status || "").toLowerCase();
  const labelMap = {
    neu: "Neu",
    bestaetigt: "Bestaetigt",
    erledigt: "Erledigt",
    storniert: "Storniert"
  };
  const label = labelMap[normalized] || normalized || "Unbekannt";
  return `<span class="status-chip status-${normalized}">${label}</span>`;
}

async function initHomePage() {
  const servicesList = document.getElementById("servicesList");
  const serviceSelect = document.getElementById("serviceSelect");
  const appointmentForm = document.getElementById("appointmentForm");
  const feedback = document.getElementById("appointmentFeedback");

  if (!servicesList || !serviceSelect || !appointmentForm || !feedback) {
    return;
  }

  try {
    const services = await fetchJson("/api/services");
    if (services.length === 0) {
      servicesList.innerHTML = '<p class="muted">Aktuell sind keine Leistungen hinterlegt.</p>';
    } else {
      servicesList.innerHTML = services
        .map(
          (service) => `
            <article class="service-card">
              <h3>${service.title}</h3>
              <p class="service-meta"><strong>Kategorie:</strong> ${service.category}</p>
              <p class="service-meta"><strong>Rechtsbasis:</strong> ${service.legalBasis}</p>
            </article>
          `
        )
        .join("");

      for (const service of services) {
        const option = document.createElement("option");
        option.value = String(service.id);
        option.textContent = service.title;
        serviceSelect.append(option);
      }
    }
  } catch (error) {
    servicesList.innerHTML = `<p class="muted">${error.message}</p>`;
  }

  appointmentForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    feedback.textContent = "";

    const formData = new FormData(appointmentForm);
    const privacyAccepted = formData.get("privacyAccepted");
    if (!privacyAccepted) {
      feedback.textContent = "Bitte Datenschutzhinweis bestaetigen.";
      return;
    }

    const payload = {
      company: String(formData.get("company") || "").trim(),
      contactName: String(formData.get("contactName") || "").trim(),
      email: String(formData.get("email") || "").trim(),
      phone: String(formData.get("phone") || "").trim(),
      serviceId: Number(formData.get("serviceId")),
      preferredDate: String(formData.get("preferredDate") || "").trim(),
      message: String(formData.get("message") || "").trim()
    };

    try {
      await fetchJson("/api/appointments/request", {
        method: "POST",
        body: JSON.stringify(payload)
      });
      appointmentForm.reset();
      feedback.textContent = "Vielen Dank. Ihre Anfrage wurde gespeichert.";
    } catch (error) {
      feedback.textContent = error.message;
    }
  });

  const cookieBanner = document.getElementById("cookieBanner");
  const acceptCookiesBtn = document.getElementById("acceptCookiesBtn");
  const accepted = window.localStorage.getItem("cookieConsent");
  if (cookieBanner && !accepted) {
    cookieBanner.classList.remove("hidden");
  }

  acceptCookiesBtn?.addEventListener("click", () => {
    window.localStorage.setItem("cookieConsent", "accepted");
    cookieBanner?.classList.add("hidden");
  });
}

async function initAdminPage() {
  const loginCard = document.getElementById("adminLoginCard");
  const dashboard = document.getElementById("adminDashboard");
  const loginForm = document.getElementById("loginForm");
  const loginFeedback = document.getElementById("loginFeedback");
  const appointmentsBody = document.getElementById("appointmentsBody");
  const filterForm = document.getElementById("filterForm");
  const editForm = document.getElementById("editForm");
  const editFeedback = document.getElementById("editFeedback");
  const refreshBtn = document.getElementById("refreshBtn");
  const logoutBtn = document.getElementById("logoutBtn");

  if (
    !loginCard ||
    !dashboard ||
    !loginForm ||
    !appointmentsBody ||
    !filterForm ||
    !editForm
  ) {
    return;
  }

  let appointments = [];

  async function checkAuth() {
    try {
      await fetchJson("/api/auth/me");
      loginCard.classList.add("hidden");
      dashboard.classList.remove("hidden");
      await loadAppointments();
    } catch {
      loginCard.classList.remove("hidden");
      dashboard.classList.add("hidden");
    }
  }

  async function loadAppointments() {
    const query = new URLSearchParams();
    const filterData = new FormData(filterForm);
    for (const [key, value] of filterData.entries()) {
      if (value) {
        query.set(key, String(value));
      }
    }

    try {
      appointments = await fetchJson(`/api/admin/appointments?${query.toString()}`);
      if (appointments.length === 0) {
        appointmentsBody.innerHTML = `
          <tr>
            <td colspan="6" class="muted">Keine Termine vorhanden.</td>
          </tr>
        `;
        editForm.classList.add("hidden");
        return;
      }

      appointmentsBody.innerHTML = appointments
        .map(
          (appointment) => `
            <tr>
              <td>${appointment.id}</td>
              <td>
                <strong>${appointment.company}</strong><br />
                <span class="muted">${appointment.contactName}</span>
              </td>
              <td>${appointment.serviceTitle}</td>
              <td>${formatDate(appointment.preferredDate)}</td>
              <td>${renderStatusChip(appointment.status)}</td>
              <td>
                <button type="button" class="btn btn-secondary edit-btn" data-id="${appointment.id}">
                  Bearbeiten
                </button>
              </td>
            </tr>
          `
        )
        .join("");
    } catch (error) {
      appointmentsBody.innerHTML = `
        <tr>
          <td colspan="6" class="muted">${error.message}</td>
        </tr>
      `;
    }
  }

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    loginFeedback.textContent = "";
    const formData = new FormData(loginForm);
    const payload = {
      email: String(formData.get("email") || "").trim(),
      password: String(formData.get("password") || "")
    };

    try {
      await fetchJson("/api/auth/login", {
        method: "POST",
        body: JSON.stringify(payload)
      });
      loginForm.reset();
      await checkAuth();
    } catch (error) {
      loginFeedback.textContent = error.message;
    }
  });

  filterForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    await loadAppointments();
  });

  refreshBtn?.addEventListener("click", async () => {
    await loadAppointments();
  });

  appointmentsBody.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLButtonElement)) {
      return;
    }
    if (!target.classList.contains("edit-btn")) {
      return;
    }

    const id = Number(target.dataset.id);
    const appointment = appointments.find((item) => item.id === id);
    if (!appointment) {
      return;
    }

    editForm.classList.remove("hidden");
    editForm.elements.id.value = String(appointment.id);
    editForm.elements.status.value = String(appointment.status || "neu");
    editForm.elements.assignedDate.value = appointment.assignedDate
      ? String(appointment.assignedDate).slice(0, 10)
      : "";
    editForm.elements.notes.value = appointment.notes || "";
    editFeedback.textContent = "";
  });

  editForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    editFeedback.textContent = "";

    const formData = new FormData(editForm);
    const id = Number(formData.get("id"));
    const payload = {
      status: String(formData.get("status") || ""),
      assignedDate: String(formData.get("assignedDate") || "").trim() || null,
      notes: String(formData.get("notes") || "").trim() || null
    };

    try {
      await fetchJson(`/api/admin/appointments/${id}`, {
        method: "PATCH",
        body: JSON.stringify(payload)
      });
      editFeedback.textContent = "Termin gespeichert.";
      await loadAppointments();
    } catch (error) {
      editFeedback.textContent = error.message;
    }
  });

  logoutBtn?.addEventListener("click", async () => {
    try {
      await fetchJson("/api/auth/logout", { method: "POST" });
    } catch {
      // ignore
    }
    await checkAuth();
  });

  await checkAuth();
}

const page = document.body?.dataset?.page;
if (page === "home") {
  initHomePage();
}
if (page === "admin") {
  initAdminPage();
}
