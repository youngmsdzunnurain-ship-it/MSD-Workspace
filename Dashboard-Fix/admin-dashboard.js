/* ==========================================================
   SkyleLight Admin Dashboard — scripts/admin-dashboard.js

   What this file does: all UI behavior for the dashboard —
   rendering sections from data, the sidebar drawer, theme
   switching, and the local (non-saving) profile-photo preview.

   UI-only build: renders from the static DEMO_DASHBOARD_DATA
   object further down, so it works with no backend at all. See
   the "Backend integration point" comment near loadDashboard()
   for exactly where to plug in a real API later — nothing else
   in this file needs to change to do that.
   ========================================================== */

(function () {
  "use strict";

  // Cached DOM references
  const els = {
    errorBanner: document.getElementById("errorBanner"),
    retryBtn: document.getElementById("retryBtn"),

    welcomeMessage: document.getElementById("welcomeMessage"),

    systemStatus: document.getElementById("systemStatus"),
    systemStatusValue: document.getElementById("systemStatusValue"),

    notificationBadge: document.getElementById("notificationBadge"),

    adminAvatar: document.getElementById("adminAvatar"),
    adminNameLabel: document.getElementById("adminNameLabel"),
    adminRoleLabel: document.getElementById("adminRoleLabel"),
    adminDetailsBody: document.getElementById("adminDetailsBody"),

    reportsGrid: document.getElementById("reportsGrid"),
    utilitiesGrid: document.getElementById("utilitiesGrid"),
    managementGrid: document.getElementById("managementGrid"),

    adminMenuBtn: document.getElementById("adminMenuBtn"),
    adminMenu: document.getElementById("adminMenu"),
    notificationBtn: document.getElementById("notificationBtn"),
    themeToggleBtn: document.getElementById("themeToggleBtn"),

    sidebar: document.getElementById("sidebar"),
    sidebarScrim: document.getElementById("sidebarScrim"),
    sidebarToggleBtn: document.getElementById("sidebarToggleBtn"),
    sidebarCloseBtn: document.getElementById("sidebarCloseBtn"),
    sidebarLinks: Array.prototype.slice.call(document.querySelectorAll(".sidebar__link[data-nav-target]")),
  };

  /* ==========================================================
     Utilities
     ========================================================== */

  // Escapes any string before it is inserted into the DOM as HTML.
  function escapeHTML(value) {
    if (value === null || value === undefined) return "";
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function initials(name) {
    if (!name || typeof name !== "string") return "--";
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return "--";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  /* ==========================================================
     Loading / error state
     ========================================================== */

  function showLoading() {
    hideError();
    setSystemStatus("loading", "Checking…");
  }

  function showError() {
    els.errorBanner.hidden = false;
    // Render intentional unavailable states instead of leaving loading skeletons.
    els.adminDetailsBody.innerHTML =
      '<div class="empty-state"><i class="fa-solid fa-user-shield" aria-hidden="true"></i><span>Administrator details will appear when dashboard data is available.</span></div>';
    els.reportsGrid.innerHTML =
      '<div class="empty-state"><i class="fa-solid fa-chart-column" aria-hidden="true"></i><span>Reports are temporarily unavailable. Retry when the connection is restored.</span></div>';
    els.utilitiesGrid.innerHTML =
      '<div class="empty-state"><i class="fa-solid fa-screwdriver-wrench" aria-hidden="true"></i><span>Utilities are temporarily unavailable.</span></div>';
    els.managementGrid.innerHTML =
      '<div class="empty-state"><i class="fa-solid fa-users-gear" aria-hidden="true"></i><span>Management facilities are temporarily unavailable.</span></div>';
  }

  function hideError() {
    els.errorBanner.hidden = true;
  }

  /* ==========================================================
     Renderers — one per dashboard section
     ========================================================== */

  function setSystemStatus(state, label) {
    const validStates = ["online", "offline", "maintenance", "warning", "loading"];
    const finalState = validStates.indexOf(state) !== -1 ? state : "warning";
    els.systemStatus.setAttribute("data-state", finalState);
    els.systemStatus.querySelector(".system-status__value").textContent = label;
  }

  function renderSystemStatus(system) {
    if (!system || typeof system !== "object") {
      setSystemStatus("warning", "Status unavailable");
      return;
    }

    const statusMap = {
      online: "All systems operational",
      offline: "System offline",
      maintenance: "Scheduled maintenance",
      warning: "Degraded performance"
    };

    const state = system.status || "warning";
    const label = system.message || statusMap[state] || "Status unknown";
    setSystemStatus(state, label);
  }

  function prefersReducedMotion() {
    return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  // Animates a number from 0 up to its target value (used for the stat
  // cards). Falls back to setting the final value immediately if the
  // user has requested reduced motion.
function animateValue(el, target, options) {
  const decimals = (options && options.decimals) || 0;
  const prefix = (options && options.prefix) || "";
  const suffix = (options && options.suffix) || "";

  function format(n) {
    return prefix + n.toLocaleString(undefined, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    }) + suffix;
  }

  if (prefersReducedMotion() || !window.requestAnimationFrame) {
    el.textContent = format(target);
    return;
  }

  const duration = 900;
  let start = null; // FIXED

  function step(timestamp) {
    if (start === null) start = timestamp;

    const progress = Math.min(
      (timestamp - start) / duration,
      1
    );

    const eased = 1 - Math.pow(1 - progress, 3);

    el.textContent = format(target * eased);

    if (progress < 1) {
      window.requestAnimationFrame(step);
    } else {
      el.textContent = format(target);
    }
  }

  window.requestAnimationFrame(step);
}

  /* ---- System Reports ---- */

  // Renders the System Reports list. Each item can be:
  //  - type "metric": an animated number (e.g. "All Users", "Monthly Credits")
  //  - type "status": a status badge only, no action button (e.g. "System Security: OK")
  //  - anything else (or omitted): the plain icon/title/description/button format
  //    also used for System Utilities and Management Facilities.
  // "icon_style" (primary/success/danger/accent/violet) tints both the icon
  // and the card background — use it meaningfully where it has one (e.g.
  // danger for Non-Active Users), and it otherwise cycles for visual variety.
  const ICON_STYLE_CYCLE = ["primary", "success", "accent", "violet"];

  function renderReports(reports) {
    const container = els.reportsGrid;

    if (!Array.isArray(reports) || reports.length === 0) {
      container.innerHTML =
        '<div class="empty-state">' +
          '<i class="fa-solid fa-folder-open" aria-hidden="true"></i>' +
          '<span>No reports available.</span>' +
        '</div>';
      return;
    }

    container.innerHTML = reports
      .map(function (item, index) {
        const icon = (item && item.icon) || "fa-square";
        const title = (item && item.title) || "Untitled";
        const type = (item && item.type) || "link";
        const style = (item && item.icon_style) || ICON_STYLE_CYCLE[index % ICON_STYLE_CYCLE.length];
        const delayStyle = ' style="--stat-delay:' + (index * 0.05) + 's"';
        const actionHTML = item && item.action_label
          ? '<button class="btn btn--secondary btn--small row__action" type="button" data-action-id="' + escapeHTML((item && item.id) || "") + '">' +
              escapeHTML(item.action_label) +
            '</button>'
          : '';

        if (type === "metric") {
          const valueId = "reportValue" + index;
          const hasValue = typeof item.value === "number";
          return (
            '<article class="row row--metric row--' + escapeHTML(style) + '"' + delayStyle + '>' +
              '<span class="row__icon row__icon--' + escapeHTML(style) + '"><i class="fa-solid ' + escapeHTML(icon) + '" aria-hidden="true"></i></span>' +
              '<span class="row__metric-value tabular" id="' + valueId + '">' + (hasValue ? "0" : "—") + '</span>' +
              '<span class="row__title">' + escapeHTML(title) + '</span>' +
              (item.meta ? '<span class="row__meta">' + escapeHTML(item.meta) + '</span>' : '') +
              actionHTML +
            '</article>'
          );
        }

        if (type === "status") {
          const isOk = /^(ok|active|healthy|good)$/i.test(item.status_label || "");
          const stateClass = item.status_state
            ? "status-pill--" + item.status_state
            : (isOk ? "" : "status-pill--warning");
          return (
            '<article class="row row--status row--' + escapeHTML(style) + '"' + delayStyle + '>' +
              '<span class="row__icon row__icon--' + escapeHTML(style) + '"><i class="fa-solid ' + escapeHTML(icon) + '" aria-hidden="true"></i></span>' +
              '<span class="row__title">' + escapeHTML(title) + '</span>' +
              '<span class="status-pill ' + stateClass + '">' + escapeHTML(item.status_label || "Unknown") + '</span>' +
              actionHTML +
            '</article>'
          );
        }

        const description = (item && item.description) || "";
        return (
          '<article class="row row--' + escapeHTML(style) + '"' + delayStyle + '>' +
            '<span class="row__icon row__icon--' + escapeHTML(style) + '"><i class="fa-solid ' + escapeHTML(icon) + '" aria-hidden="true"></i></span>' +
            '<div class="row__text">' +
              '<div class="row__title">' + escapeHTML(title) + '</div>' +
              (description ? '<div class="row__description">' + escapeHTML(description) + '</div>' : '') +
            '</div>' +
            actionHTML +
          '</article>'
        );
      })
      .join("");

    reports.forEach(function (item, index) {
      if (!item || item.type !== "metric" || typeof item.value !== "number") return;
      const el = document.getElementById("reportValue" + index);
      if (!el) return;
    
      animateValue(el, item.value, {
        decimals: item.decimals || 0,
        prefix: item.prefix || "",
        suffix: item.suffix || ""
      });
    });
  }

  /* ---- System Utilities & Management Facilities (shared list renderer) ---- */

  function renderRowList(container, items, emptyMessage) {
    if (!Array.isArray(items) || items.length === 0) {
      container.innerHTML =
        '<div class="empty-state">' +
          '<i class="fa-solid fa-folder-open" aria-hidden="true"></i>' +
          '<span>' + escapeHTML(emptyMessage) + '</span>' +
        '</div>';
      return;
    }

    container.innerHTML = items
      .map(function (item, index) {
        const icon = (item && item.icon) || "fa-square";
        const title = (item && item.title) || "Untitled";
        const description = (item && item.description) || "";
        const actionLabel = (item && item.action_label) || "Open";
        const style = (item && item.icon_style) || ICON_STYLE_CYCLE[index % ICON_STYLE_CYCLE.length];

        return (
          '<article class="row row--' + escapeHTML(style) + '">' +
            '<span class="row__icon row__icon--' + escapeHTML(style) + '"><i class="fa-solid ' + escapeHTML(icon) + '" aria-hidden="true"></i></span>' +
            '<div class="row__text">' +
              '<div class="row__title">' + escapeHTML(title) + '</div>' +
              (description ? '<div class="row__description">' + escapeHTML(description) + '</div>' : '') +
            '</div>' +
            '<button class="btn btn--secondary btn--small row__action" type="button" data-action-id="' + escapeHTML((item && item.id) || "") + '">' +
              escapeHTML(actionLabel) +
            '</button>' +
          '</article>'
        );
      })
      .join("");
  }

  function renderUtilities(utilities) {
    renderRowList(els.utilitiesGrid, utilities, "No utilities are currently available.");
  }

  function renderManagement(management) {
    renderRowList(els.managementGrid, management, "No management facilities are currently available.");
  }

  /* ---- Header: notification bell badge ---- */

  function renderNotifications(notifications) {
    const unread = notifications && typeof notifications.unread === "number" ? notifications.unread : 0;

    if (unread > 0) {
      els.notificationBadge.hidden = false;
      els.notificationBadge.textContent = unread > 99 ? "99+" : String(unread);
    } else {
      els.notificationBadge.hidden = true;
    }
  }

  /* ---- Admin Details: profile card ---- */

  function renderAdmin(admin) {
    admin = admin || {};

    const name = admin.name || "Unknown administrator";
    const role = admin.role || "Administrator";

    els.adminAvatar.textContent = initials(name);
    els.adminNameLabel.textContent = name;
    els.adminRoleLabel.textContent = role;

    if (admin.welcome_message) {
      els.welcomeMessage.textContent = admin.welcome_message;
    }

    const isActive = /active/i.test(admin.status || "");
    const statusPillClass = isActive ? "status-pill" : "status-pill status-pill--warning";
    const statusLabel = admin.status || "Status unavailable";

    // Admin ID is internal/backend information and is intentionally never
    // rendered anywhere in this UI, even if the API includes it.
    const metaRows = [
      { icon: "fa-id-badge", value: role },
      { icon: "fa-chart-pie", value: admin.shareholding },
      { icon: "fa-envelope", value: admin.email }
    ].filter(function (row) { return row.value; });

    const metaHTML = metaRows
      .map(function (row) {
        return (
          '<div class="identity-meta-row">' +
            '<i class="fa-solid ' + row.icon + '" aria-hidden="true"></i>' +
            '<span class="tabular">' + escapeHTML(row.value) + '</span>' +
          '</div>'
        );
      })
      .join("");

    const statusRowHTML =
      '<div class="identity-meta-row">' +
        '<i class="fa-solid fa-circle-check" aria-hidden="true"></i>' +
        '<span class="' + statusPillClass + '">' + escapeHTML(statusLabel) + '</span>' +
      '</div>';

    const hasPhoto = !!admin.photo_url;
    const portraitImgHTML =
      '<img class="identity-strip__portrait" id="adminPortraitImg" alt=""' +
        (hasPhoto ? ' src="' + escapeHTML(admin.photo_url) + '"' : '') +
        (hasPhoto ? '' : ' style="display:none"') +
      '>';
    const portraitFallbackHTML =
      '<span class="identity-strip__portrait identity-strip__portrait--fallback" id="adminPortraitFallback"' +
        (hasPhoto ? ' style="display:none"' : '') +
        ' aria-hidden="true"><i class="fa-solid fa-user"></i></span>';

    els.adminDetailsBody.innerHTML =
      '<div class="identity-strip">' +
        '<div class="identity-strip__photo-panel">' +
          '<div class="identity-strip__photo-wrap">' +
            portraitImgHTML + portraitFallbackHTML +
            '<button class="photo-action-btn photo-action-btn--upload" id="photoUploadBtn" type="button" aria-label="Test a profile photo (preview only, not saved)">' +
              '<i class="fa-solid fa-camera" aria-hidden="true"></i>' +
            '</button>' +
            '<button class="photo-action-btn photo-action-btn--remove" id="photoRemoveBtn" type="button" aria-label="Remove test photo"' + (hasPhoto ? '' : ' hidden') + '>' +
              '<i class="fa-solid fa-xmark" aria-hidden="true"></i>' +
            '</button>' +
            '<input type="file" id="photoFileInput" accept="image/*" hidden>' +
          '</div>' +
        '</div>' +
        '<div class="identity-strip__info-panel">' +
          '<div class="identity-strip__name">' + escapeHTML(name) + '</div>' +
          metaHTML + statusRowHTML +
        '</div>' +
      '</div>';

    wirePhotoTestControls();
  }

  // Lets the person try a local image in the profile circle to see how it
  // looks — purely client-side preview, nothing is uploaded or saved.
  // Re-wired every time renderAdmin() rebuilds the markup.
  const testPhotoObjectUrl = null;

  function wirePhotoTestControls() {
    const uploadBtn = document.getElementById("photoUploadBtn");
    const removeBtn = document.getElementById("photoRemoveBtn");
    const fileInput = document.getElementById("photoFileInput");
    const img = document.getElementById("adminPortraitImg");
    const fallback = document.getElementById("adminPortraitFallback");
    if (!uploadBtn || !removeBtn || !fileInput || !img || !fallback) return;

    uploadBtn.addEventListener("click", function () {
      fileInput.click();
    });

    fileInput.addEventListener("change", function () {
      const file = fileInput.files && fileInput.files[0];
      if (!file) return;

      if (testPhotoObjectUrl) {
        URL.revokeObjectURL(testPhotoObjectUrl);
      }
      testPhotoObjectUrl = URL.createObjectURL(file);

      img.src = testPhotoObjectUrl;
      img.style.display = "block";
      fallback.style.display = "none";
      removeBtn.hidden = false;
    });

    removeBtn.addEventListener("click", function () {
      if (testPhotoObjectUrl) {
        URL.revokeObjectURL(testPhotoObjectUrl);
        testPhotoObjectUrl = null;
      }
      img.removeAttribute("src");
      img.style.display = "none";
      fallback.style.display = "flex";
      removeBtn.hidden = true;
      fileInput.value = "";
    });
  }

  /* ==========================================================
     Demo data (UI-only build)
     ========================================================== */
  // This build renders the dashboard from the static object below so it
  // works on its own, with no backend required. When a real API is ready,
  // point loadDashboard() at fetchDashboardDataFromApi() instead (see the
  // "Backend integration point" comment further down) — the data shape
  // below is exactly what that endpoint is expected to return.

/* 

  const DEMO_DASHBOARD_DATA = {
    admin: {
      id: "ADM001",
      name: "John Ella",
      email: "john.ella@skylelight.com",
      role: "Founder",
      status: "Account active",
      shareholding: "2,000 shares | 20%",
      welcome_message: "Manage and monitor the SkyleLight platform from your administration dashboard."
    },
    system: { status: "online", message: "All systems operational" },
    notifications: { unread: 4 },
    reports: [
      { id: "all_users", icon: "fa-users", title: "All Users", type: "metric", icon_style: "primary", value: 2868345 },
      { id: "active_users", icon: "fa-user-check", title: "Active Users", type: "metric", icon_style: "success", value: 2868200 },
      { id: "inactive_users", icon: "fa-user-slash", title: "Non-Active Users", type: "metric", icon_style: "danger", value: 145 },
      { id: "monthly_credits", icon: "fa-arrow-trend-up", title: "Monthly Credits", type: "metric", icon_style: "success", value: 5867500, prefix: "\u20a6", meta: "5 Oct 2026" },
      { id: "monthly_debits", icon: "fa-arrow-trend-down", title: "Monthly Debits", type: "metric", icon_style: "danger", value: 3245800, prefix: "\u20a6", meta: "Sept 2026" },
      { id: "net_income", icon: "fa-database", title: "Net Income", type: "metric", icon_style: "primary", value: 2621700, prefix: "\u20a6", meta: "Sept 2026" },
      { id: "account_reconciliation", icon: "fa-arrows-rotate", title: "Account Reconciliation", type: "status", icon_style: "primary", status_label: "OK", status_state: "success" },
      { id: "system_security", icon: "fa-shield-halved", title: "System Security", type: "status", icon_style: "violet", status_label: "OK", status_state: "success" },
      { id: "database_security", icon: "fa-database", title: "Database Security", type: "status", icon_style: "accent", status_label: "OK", status_state: "success" }
    ],
    utilities: [
      { id: "contribution", icon: "fa-hand-holding-dollar", title: "Contribution", description: "View and manage staff contributions.", action_label: "Open" },
      { id: "market", icon: "fa-shop", title: "Market", description: "Manage marketplace listings and activity.", action_label: "Open" },
      { id: "shares", icon: "fa-chart-pie", title: "Shares", description: "View shareholding and equity records.", action_label: "Open" }
    ],
    management: [
      { id: "add_admins", icon: "fa-user-plus", title: "Add Admins", description: "Create and configure new administrator accounts.", action_label: "Open" },
      { id: "feedback", icon: "fa-comment-dots", title: "Feedback", description: "Review feedback submitted across the platform.", action_label: "Open" },
      { id: "security", icon: "fa-lock", title: "Security", description: "Configure access and security policies.", action_label: "Open" },
      { id: "transactions", icon: "fa-money-bill-transfer", title: "Transactions", description: "Review platform transaction activity.", action_label: "Open" }
    ]
  };

*/

  /* ==========================================================
     Data loading
     ========================================================== */
/*

  function loadDashboard() {
    showLoading();

    // Brief delay so the loading skeletons are visible, then render the
    // static demo data. No network request is made in this UI-only build.
    window.setTimeout(function () {
      hideError();
      applyDashboardData(DEMO_DASHBOARD_DATA);
    }, 300);
  }
*/

  // ---- Backend integration point ---------------------------------------
  // Not called anywhere in this build. When a real backend is available,
  // swap the body of loadDashboard() above for something like:
  //
     function loadDashboard() {
       showLoading();
       fetchDashboardDataFromApi()
        .then(function (data) { hideError(); applyDashboardData(data); })
         .catch(function (err) {
           console.error("Failed to load dashboard data:", err);
          showError();
           setSystemStatus("warning", "Unable to reach server");
         });
     }
  
  // Per your note: this uses standard HTTP status codes (401 = not logged
  // in, 403 = logged in but not permitted) rather than a custom
  // success/failed string, because that's what fetch()'s response.status
  // and response.ok already understand natively — no extra parsing needed.
  // If your backend returns 401/403, this UI-only build has no login page
  // to redirect to (out of scope here), so that redirect is a TODO for
  // whoever wires this function up to the real endpoint — see README.md
  // "Connecting a real backend" for the exact spot to add it.
    function fetchDashboardDataFromApi() {
    const API_ENDPOINT = "/api/admin/dashboard";
    const payload = {
      action: "fetch-dashboard-details",
      deviceId: Device.getId()
    };

    return fetch(API_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Client": "web"
      },
      credentials: "include",
      body: JSON.stringify(payload)
    }).then(function (response) {
     
      if (response.status === 401) {
        // Not authenticated → login page
        window.location.href = "/admin-login";
        throw new Error("unauthorized");
      }
      if (response.status === 403) {
        // Unrecognized device / missing device → login
        window.location.href = "/";
        throw new Error("forbidden");
      }
      if (!response.ok) {
        throw new Error("server_error");
      }
      return response.json();
    }).then(function (data) {
        
      if (!data || typeof data !== "object") {
        throw new Error("invalid_response");
      }
      return data;
    });
  }
  // ------------------------------------------------------------------

  // Renders each section independently so a problem in one section
  // never prevents the others from rendering.
  function applyDashboardData(data) {
    try {
      renderAdmin(data.admin);
    } catch (e) {
      console.error("Failed to render admin details:", e);
    }

    try {
      renderSystemStatus(data.system);
    } catch (e) {
      console.error("Failed to render system status:", e);
    }

    try {
      renderNotifications(data.notifications);
    } catch (e) {
      console.error("Failed to render notifications:", e);
    }

    try {
      renderReports(data.reports);
    } catch (e) {
      console.error("Failed to render reports:", e);
    }

    try {
      renderUtilities(data.utilities);
    } catch (e) {
      console.error("Failed to render utilities:", e);
    }

    try {
      renderManagement(data.management);
    } catch (e) {
      console.error("Failed to render management facilities:", e);
    }
  }

  /* ==========================================================
     Theme (light / dark)
     ========================================================== */

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);

    const icon = els.themeToggleBtn.querySelector("i");
    if (icon) {
      icon.className = theme === "dark" ? "fa-solid fa-sun" : "fa-solid fa-moon";
    }
    els.themeToggleBtn.setAttribute(
      "aria-label",
      theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
    );

    try {
      localStorage.setItem("sl-theme", theme);
    } catch (e) {
      // Storage may be unavailable (private browsing, disabled cookies, etc.)
      // — the toggle still works for the current page view.
    }
  }

  function initTheme() {
    // The inline script in <head> already set data-theme before first paint;
    // this just syncs the toggle icon/label to match it.
    const current = document.documentElement.getAttribute("data-theme") || "light";
    applyTheme(current);
  }

  function toggleTheme() {
    const current = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
    applyTheme(current === "dark" ? "light" : "dark");
  }

  /* ==========================================================
     Sidebar navigation (mobile drawer + scroll-spy highlighting)
     ========================================================== */

  function setSidebarOpen(open) {
    els.sidebar.classList.toggle("is-open", open);
    els.sidebarScrim.hidden = !open;
    els.sidebarToggleBtn.setAttribute("aria-expanded", String(open));
  }

  function wireSidebar() {
    els.sidebarToggleBtn.addEventListener("click", function () {
      setSidebarOpen(!els.sidebar.classList.contains("is-open"));
    });

    els.sidebarScrim.addEventListener("click", function () {
      setSidebarOpen(false);
    });

    els.sidebarCloseBtn.addEventListener("click", function () {
      setSidebarOpen(false);
    });

    els.sidebarLinks.forEach(function (link) {
      link.addEventListener("click", function () {
        setSidebarOpen(false);
      });
    });

    if (!("IntersectionObserver" in window)) return;

    const sections = els.sidebarLinks
      .map(function (link) { return document.getElementById(link.getAttribute("data-nav-target")); })
      .filter(Boolean);

    const observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          const id = entry.target.getAttribute("id");
          els.sidebarLinks.forEach(function (link) {
            const isMatch = link.getAttribute("data-nav-target") === id;
            link.classList.toggle("is-active", isMatch);
            if (isMatch) {
              link.setAttribute("aria-current", "true");
            } else {
              link.removeAttribute("aria-current");
            }
          });
        });
      },
      { rootMargin: "-45% 0px -50% 0px", threshold: 0 }
    );

    sections.forEach(function (section) { observer.observe(section); });
  }

  function toggleAdminMenu(forceState) {
    const isHidden = els.adminMenu.hidden;
    const shouldOpen = typeof forceState === "boolean" ? forceState : isHidden;
    els.adminMenu.hidden = !shouldOpen;
    els.adminMenuBtn.setAttribute("aria-expanded", String(shouldOpen));
  }

  function wireInteractions() {
    els.retryBtn.addEventListener("click", loadDashboard);

    els.themeToggleBtn.addEventListener("click", toggleTheme);

    els.adminMenuBtn.addEventListener("click", function (event) {
      event.stopPropagation();
      toggleAdminMenu();
    });

    document.addEventListener("click", function (event) {
      if (!els.adminMenu.hidden && !els.adminMenu.contains(event.target) && event.target !== els.adminMenuBtn) {
        toggleAdminMenu(false);
      }
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        toggleAdminMenu(false);
        setSidebarOpen(false);
      }
    });

    els.notificationBtn.addEventListener("click", function () {
      // Backend integration point: open the notifications panel/list.
      // Left intentionally minimal until the notifications API exists.
    });
  }

  /* ==========================================================
     Init
     ========================================================== */

  document.addEventListener("DOMContentLoaded", function () {
    initTheme();
    wireInteractions();
    wireSidebar();
    loadDashboard();
  });
})();
