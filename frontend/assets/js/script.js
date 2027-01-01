/* ===== Helper Konfigurasi URL API Global ===== */
const API_BASE_URL = ["localhost", "127.0.0.1", ""].includes(
  window.location.hostname,
)
  ? ""
  : "";

function apiUrl(endpointPath) {
  if (!endpointPath) return "";
  if (/^https?:\/\//i.test(endpointPath)) return endpointPath;
  const cleanPath = endpointPath.startsWith("/")
    ? endpointPath
    : `/${endpointPath}`;
  return `${API_BASE_URL}${cleanPath}`;
}

/* ===== Helper Escaping Global ===== */
function escapeHTMLGlobal(str) {
  return String(str ?? "").replace(
    /[&<>"']/g,
    (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;",
      })[char],
  );
}

/* ===== Lucide Icons Loader & Helper ===== */
function lucideIcon(name, cls = "w-4 h-4 inline-block shrink-0") {
  return `<i data-lucide="${name}" class="${cls}"></i>`;
}

function refreshLucideIcons() {
  if (window.lucide && typeof window.lucide.createIcons === "function") {
    window.lucide.createIcons();
  }
}

(function loadLucideCDN() {
  if (window.lucide || document.getElementById("lucide-cdn-script")) return;
  const s = document.createElement("script");
  s.id = "lucide-cdn-script";
  s.src = "https://unpkg.com/lucide@latest/dist/umd/lucide.min.js";
  s.onload = () => refreshLucideIcons();
  document.head.appendChild(s);
})();

/* ===== Helper Membaca Data User Login ===== */
function getLoggedInUser() {
  try {
    const raw = sessionStorage.getItem("user");
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

/* ===== Sidebar per peran dengan Data Profil Real ===== */
/* ===== Sidebar per peran ===== */

function renderSidebar() {
  const el = document.getElementById("sidebar");
  if (!el) return;
  const a = el.dataset.active,
    d = "dashboard",
    t = ["tentang", "info", "Tentang Aplikasi"];

  const user = getLoggedInUser();
  const role = el.dataset.role || (user ? user.role : "siswa");
  const isKontrol =
    (user && user.kelompok && user.kelompok.toLowerCase() === "kontrol") ||
    sessionStorage.getItem("kelompok") === "kontrol";

  // Konfigurasi Navigasi per Peran (menggunakan Lucide icon names)
  const navConfigs = {
    siswa: isKontrol
      ? [["tes", "file-text", "Tes"], ["nilai", "award", "Nilai"], t]
      : [
          [d, "layout-dashboard", "Dashboard"],
          ["materi", "book-open", "Materi"],
          ["proyek", "clipboard-list", "Proyek"],
          ["tes", "file-text", "Pretest & Posttest"],
          ["nilai", "award", "Nilai"],
          t,
        ],
    guru: [
      [d, "layout-dashboard", "Dashboard"],
      ["materi", "book-open", "Materi"],
      ["proyek", "clipboard-list", "Proyek"],
      ["kelola-tes", "file-text", "Kelola Tes"],
      ["penilaian", "check-square", "Penilaian"],
      t,
    ],
    admin: [
      [d, "layout-dashboard", "Dashboard"],
      ["guru", "user-check", "Data Guru"],
      ["kelas", "school", "Data Kelas"],
      ["siswa", "graduation-cap", "Data Siswa"],
      ["materi", "book-open", "Materi"],
      ["proyek", "clipboard-list", "Proyek"],
      t,
    ],
  };

  const navList = navConfigs[role] || navConfigs.siswa;

  // Nama & Keterangan Real Profil dari User yang Login
  let displayName = "Pengguna";
  let displayInfo = "Pengguna Sistem";
  let displayAvatarIcon = "user";

  if (role === "admin") {
    displayAvatarIcon = "shield-check";
    displayName = user && user.nama ? user.nama : "Administrator";
    displayInfo = user && user.email ? user.email : "Pengelola Sistem";
  } else if (role === "guru") {
    displayAvatarIcon = "user-check";
    displayName = user && user.nama ? user.nama : "Guru Wali";
    if (user && user.mapel) {
      displayInfo = `Guru ${user.mapel}`;
    } else if (user && user.nip) {
      displayInfo = `Guru · NIP: ${user.nip}`;
    } else {
      displayInfo = "Guru Wali";
    }
  } else {
    // Siswa
    displayAvatarIcon = "graduation-cap";
    displayName = user && user.nama ? user.nama : "Siswa Ardu-Labs";
    if (user && user.nama_kelas) {
      displayInfo = user.kelompok
        ? `Siswa ${user.nama_kelas} · ${user.kelompok}`
        : `Siswa ${user.nama_kelas}`;
    } else if (user && user.nis) {
      displayInfo = `Siswa · NIS: ${user.nis}`;
    } else if (isKontrol) {
      displayInfo = "Siswa · Kelompok Kontrol";
    } else {
      displayInfo = "Siswa Kelas Eksperimen";
    }
  }

  const photoUrl = user && user.foto_profil ? apiUrl(user.foto_profil) : null;
  const fallbackAvatarHtml = lucideIcon(
    displayAvatarIcon,
    "w-7 h-7 text-blue-600",
  );
  const avatarInner = photoUrl
    ? `<img src="${escapeHTMLGlobal(photoUrl)}" alt="Foto Profil" onerror="this.style.display='none'">`
    : fallbackAvatarHtml;

  const inRoleDir = /\/(admin|guru|siswa)\//i.test(window.location.pathname);
  const prefix = inRoleDir ? "../" : "";
  const rolePrefix = inRoleDir ? "" : `${role}/`;

  const getNavHref = (key) => {
    if (key === "tentang") return `${prefix}tentang.html`;
    if ((role === "admin" || role === "guru") && key === "materi") {
      return `${prefix}kelola-materi.html`;
    }
    if ((role === "admin" || role === "guru") && key === "proyek") {
      return `${prefix}kelola-proyek.html`;
    }
    return `${rolePrefix}${key}.html`;
  };

  const isCollapsed = localStorage.getItem("sidebarCollapsed") === "true";
  el.className = "sidebar md:sticky md:top-0 md:h-screen shrink-0" + (isCollapsed ? " collapsed" : "");
  el.innerHTML =
    `<button type="button" id="sidebarToggleBtn" class="sidebar-toggle-btn" title="${isCollapsed ? "Perluas Sidebar" : "Sembunyikan Sidebar"}">
      ${lucideIcon(isCollapsed ? "menu" : "panel-left-close", "w-4 h-4")}
    </button>
    <div class="profile">
      <div id="sidebarProfileBtn" class="profile-trigger" title="Klik untuk ubah profil, foto &amp; password">
        <div class="avatar">${avatarInner}</div>
        <div class="profile-meta">
          <h3 title="${escapeHTMLGlobal(displayName)}">${escapeHTMLGlobal(displayName)}</h3>
          <p title="${escapeHTMLGlobal(displayInfo)}">${escapeHTMLGlobal(displayInfo)}</p>
          <span class="inline-flex items-center gap-1 mt-1.5 text-[11px] px-2.5 py-0.5 rounded-full bg-white/15 text-white/90">${lucideIcon("pencil", "w-3 h-3")} Ubah Profil</span>
        </div>
      </div>
    </div>
    <nav class="nav">` +
    navList
      .map(
        (i) =>
          `<a href="${getNavHref(i[0])}" title="${escapeHTMLGlobal(i[2])}" class="nav-link${i[0] === a ? " active" : ""}">${lucideIcon(i[1], "w-5 h-5 shrink-0")}<span class="nav-label">${i[2]}</span></a>`,
      )
      .join("") +
    `<a href="${prefix}index.html" title="Logout" class="nav-link logout-btn">${lucideIcon("log-out", "w-5 h-5 shrink-0")}<span class="nav-label">Logout</span></a></nav>`;

  const toggleBtn = el.querySelector("#sidebarToggleBtn");
  const isMobile = () => window.innerWidth < 768;

  let backdrop = document.getElementById("sidebarBackdrop");
  if (!backdrop) {
    backdrop = document.createElement("div");
    backdrop.id = "sidebarBackdrop";
    backdrop.className = "sidebar-backdrop";
    document.body.appendChild(backdrop);
  }

  let mobileBtn = document.getElementById("mobileMenuBtn");
  if (!mobileBtn) {
    mobileBtn = document.createElement("button");
    mobileBtn.type = "button";
    mobileBtn.id = "mobileMenuBtn";
    mobileBtn.className = "mobile-menu-btn";
    mobileBtn.title = "Buka Menu";
    mobileBtn.innerHTML = lucideIcon("menu", "w-5 h-5");
    document.body.appendChild(mobileBtn);
  }

  let dragEdge = document.getElementById("sidebarDragEdge");
  if (!dragEdge) {
    dragEdge = document.createElement("div");
    dragEdge.id = "sidebarDragEdge";
    dragEdge.className = "sidebar-drag-edge";
    document.body.appendChild(dragEdge);
  }

  const openMobileSidebar = () => {
    el.classList.add("mobile-open");
    backdrop.classList.add("show");
  };
  const closeMobileSidebar = () => {
    el.classList.remove("mobile-open");
    backdrop.classList.remove("show");
  };

  mobileBtn.onclick = () => {
    if (el.classList.contains("mobile-open")) closeMobileSidebar();
    else openMobileSidebar();
  };
  backdrop.onclick = closeMobileSidebar;

  // Touch drag-to-open from left edge & drag-to-close on sidebar (Android & iOS)
  let dragStartX = null;
  let dragCurrentX = null;
  dragEdge.addEventListener(
    "touchstart",
    (e) => {
      if (!isMobile()) return;
      dragStartX = e.touches[0].clientX;
      dragCurrentX = dragStartX;
      el.style.transition = "none";
    },
    { passive: true },
  );
  dragEdge.addEventListener(
    "touchmove",
    (e) => {
      if (dragStartX === null || !isMobile()) return;
      dragCurrentX = e.touches[0].clientX;
      const dx = Math.max(
        0,
        Math.min(el.offsetWidth, dragCurrentX - dragStartX),
      );
      el.style.transform = `translateX(${dx - el.offsetWidth}px)`;
    },
    { passive: true },
  );
  dragEdge.addEventListener("touchend", () => {
    if (dragStartX === null || !isMobile()) return;
    const dx = dragCurrentX - dragStartX;
    el.style.transition = "";
    el.style.transform = "";
    if (dx > 50) openMobileSidebar();
    else closeMobileSidebar();
    dragStartX = null;
    dragCurrentX = null;
  });

  el.addEventListener(
    "touchstart",
    (e) => {
      if (!isMobile() || !el.classList.contains("mobile-open")) return;
      dragStartX = e.touches[0].clientX;
      dragCurrentX = dragStartX;
      el.style.transition = "none";
    },
    { passive: true },
  );
  el.addEventListener(
    "touchmove",
    (e) => {
      if (
        dragStartX === null ||
        !isMobile() ||
        !el.classList.contains("mobile-open")
      )
        return;
      dragCurrentX = e.touches[0].clientX;
      const dx = Math.min(0, dragCurrentX - dragStartX);
      el.style.transform = `translateX(${dx}px)`;
    },
    { passive: true },
  );
  el.addEventListener("touchend", () => {
    if (dragStartX === null || !isMobile()) return;
    const dx = dragCurrentX - dragStartX;
    el.style.transition = "";
    el.style.transform = "";
    if (dx < -50) closeMobileSidebar();
    dragStartX = null;
    dragCurrentX = null;
  });

  if (toggleBtn) {
    toggleBtn.addEventListener("click", () => {
      if (isMobile()) {
        closeMobileSidebar();
        return;
      }
      const collapsedNow = el.classList.toggle("collapsed");
      localStorage.setItem("sidebarCollapsed", collapsedNow ? "true" : "false");
      toggleBtn.innerHTML = lucideIcon(
        collapsedNow ? "menu" : "panel-left-close",
        "w-4 h-4",
      );
      toggleBtn.title = collapsedNow
        ? "Perluas Sidebar"
        : "Sembunyikan Sidebar";
      refreshLucideIcons();
    });
  }
  refreshLucideIcons();

  const avatarEl = el.querySelector(".avatar");
  if (avatarEl && photoUrl) {
    avatarEl.title = "Klik untuk perbesar foto profil";
    avatarEl.addEventListener("click", (e) => {
      e.stopPropagation();
      let lb = document.getElementById("avatarLightboxModal");
      if (!lb) {
        lb = document.createElement("div");
        lb.id = "avatarLightboxModal";
        lb.className =
          "fixed inset-0 z-[100] bg-black/90 flex flex-col items-center justify-center p-4 backdrop-blur-sm";
        document.body.appendChild(lb);
      }
      lb.innerHTML = `
        <button type="button" id="closeAvatarLightbox" class="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white text-xl flex items-center justify-center">&times;</button>
        <img src="${escapeHTMLGlobal(photoUrl)}" alt="${escapeHTMLGlobal(displayName)}" class="max-w-[90vw] max-h-[80vh] rounded-2xl object-contain shadow-2xl" />
        <p class="text-white/90 text-sm font-medium mt-3">${escapeHTMLGlobal(displayName)}</p>
      `;
      lb.classList.remove("hidden");
      const closeLb = () => lb.classList.add("hidden");
      lb.querySelector("#closeAvatarLightbox").onclick = closeLb;
      lb.onclick = (ev) => {
        if (ev.target === lb) closeLb();
      };
    });
  }

  const profileBtn = el.querySelector("#sidebarProfileBtn");
  if (profileBtn) {
    profileBtn.addEventListener("click", () => {
      if (typeof openProfileModal === "function") {
        openProfileModal();
      }
    });
  }

  // Logout handler untuk membersihkan sesi autentikasi
  const logoutBtn = el.querySelector(".logout-btn");
  if (logoutBtn) {
    logoutBtn.addEventListener("click", (e) => {
      e.preventDefault();
      sessionStorage.clear();
      window.location.href = `${prefix}index.html`;
    });
  }

  // Jalankan animasi sidebar setelah render
  if (typeof window.initAllAnimations === "function") {
    // Kecil delay agar DOM sidebar benar-benar terpasang
    setTimeout(() => {
      if (typeof window.initSidebarAnimationPublic === "function") {
        window.initSidebarAnimationPublic();
      }
    }, 50);
  }
}

/* ===== Pop-up Modal Ubah Profil, Foto & Password (Semua User) ===== */
function openProfileModal() {
  const user = getLoggedInUser();
  const token = sessionStorage.getItem("token");
  if (!user || !token) return;

  let modal = document.getElementById("globalProfileModal");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "globalProfileModal";
    modal.className =
      "hidden fixed inset-0 bg-slate-950/75 backdrop-blur-sm z-[80] flex items-center justify-center p-4";
    document.body.appendChild(modal);
  }

  // Tutup drawer sidebar mobile jika sedang terbuka
  const sidebarEl = document.getElementById("sidebar");
  const sidebarBackdrop = document.getElementById("sidebarBackdrop");
  if (sidebarEl) sidebarEl.classList.remove("mobile-open");
  if (sidebarBackdrop) sidebarBackdrop.classList.remove("show");

  const fallbackEmoji =
    user.role === "admin" ? "🛠️" : user.role === "guru" ? "👨‍🏫" : "👨‍🎓";
  const currentPhoto = user.foto_profil ? apiUrl(user.foto_profil) : null;

  const identityNote =
    user.role === "guru"
      ? `NIP: ${user.nip || "-"} · Mapel: ${user.mapel || "-"}`
      : user.role === "siswa"
        ? `NIS: ${user.nis || "-"} · Kelas: ${user.nama_kelas || "-"}${user.kelompok ? ` (${user.kelompok})` : ""}`
        : "Peran: Administrator";

  modal.innerHTML = `
    <div class="rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl border border-white/20 bg-slate-900/95 text-slate-100">
      <div class="flex items-center justify-between pb-3 border-b border-white/15">
        <div>
          <h2 class="text-xl font-bold text-white">Pengaturan Profil</h2>
          <p class="text-xs text-slate-300 mt-0.5">${escapeHTMLGlobal(identityNote)}</p>
        </div>
        <button type="button" id="closeProfileModal" class="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xl leading-none flex items-center justify-center">&times;</button>
      </div>

      <form id="globalProfileForm" class="mt-4 space-y-4 text-sm">
        <div id="profileModalMsg" class="hidden p-3 rounded-xl text-xs"></div>

        <!-- FOTO PROFIL -->
        <div class="flex items-center gap-4 bg-gray-50 p-4 rounded-xl border border-gray-200">
          <div id="profilePreviewWrap" class="w-16 h-16 rounded-full bg-white border shadow-sm flex items-center justify-center overflow-hidden text-2xl flex-shrink-0">
            ${
              currentPhoto
                ? `<img src="${escapeHTMLGlobal(currentPhoto)}" alt="Preview" class="w-full h-full object-cover">`
                : fallbackEmoji
            }
          </div>
          <div class="flex-1 min-w-0">
            <label class="block text-xs font-bold text-gray-600 mb-1">Foto Profil (JPG/PNG/WebP, maks 5MB)</label>
            <input type="file" id="profFotoInput" accept="image/*" class="text-xs w-full">
            ${
              currentPhoto
                ? `
              <label class="inline-flex items-center gap-1.5 text-xs text-red-600 mt-1.5 cursor-pointer">
                <input type="checkbox" id="profClearFoto"> Hapus foto profil saat ini
              </label>
            `
                : ""
            }
          </div>
        </div>

        <!-- DATA DIRI -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div class="md:col-span-2">
            <label class="block text-xs font-bold text-gray-600 mb-1">Nama Lengkap <span class="text-red-500">*</span></label>
            <input type="text" id="profNama" required value="${escapeHTMLGlobal(user.nama || "")}" class="field">
          </div>
          <div>
            <label class="block text-xs font-bold text-gray-600 mb-1">Username <span class="text-red-500">*</span></label>
            <input type="text" id="profUsername" required value="${escapeHTMLGlobal(user.username || "")}" class="field">
          </div>
          <div>
            <label class="block text-xs font-bold text-gray-600 mb-1">Email</label>
            <input type="email" id="profEmail" value="${escapeHTMLGlobal(user.email || "")}" placeholder="nama@email.com" class="field">
          </div>
        </div>

        <!-- UBAH PASSWORD (OPSIONAL) -->
        <div class="bg-blue-50/50 border border-blue-100 rounded-xl p-4 space-y-3">
          <div>
            <h3 class="text-xs font-bold text-gray-700 uppercase tracking-wider">Ubah Password (Opsional)</h3>
            <p class="text-[11px] text-gray-500">Kosongkan jika tidak ingin mengganti password.</p>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-bold text-gray-600 mb-1">Password Saat Ini</label>
              <input type="password" id="profOldPass" placeholder="••••••••" class="field bg-white">
            </div>
            <div>
              <label class="block text-xs font-bold text-gray-600 mb-1">Password Baru</label>
              <input type="password" id="profNewPass" placeholder="Min. 4 karakter" class="field bg-white">
            </div>
          </div>
        </div>

        <div class="flex justify-end gap-2 pt-2">
          <button type="button" id="cancelProfileModal" class="px-4 py-2 border border-gray-300 rounded-xl text-gray-700 hover:bg-gray-50 transition">Batal</button>
          <button type="submit" id="saveProfileBtn" class="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-5 py-2 rounded-xl transition">Simpan Profil</button>
        </div>
      </form>
    </div>
  `;

  modal.classList.remove("hidden");

  const closeModal = () => modal.classList.add("hidden");
  document.getElementById("closeProfileModal").onclick = closeModal;
  document.getElementById("cancelProfileModal").onclick = closeModal;

  const fotoInput = document.getElementById("profFotoInput");
  const previewWrap = document.getElementById("profilePreviewWrap");
  fotoInput.onchange = () => {
    const file = fotoInput.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (ev) => {
        previewWrap.innerHTML = `<img src="${ev.target.result}" alt="Preview" class="w-full h-full object-cover">`;
      };
      reader.readAsDataURL(file);
    }
  };

  document.getElementById("globalProfileForm").onsubmit = async (e) => {
    e.preventDefault();
    const msgBox = document.getElementById("profileModalMsg");
    const saveBtn = document.getElementById("saveProfileBtn");
    msgBox.classList.add("hidden");

    const fd = new FormData();
    fd.append("nama", document.getElementById("profNama").value.trim());
    fd.append("username", document.getElementById("profUsername").value.trim());
    fd.append("email", document.getElementById("profEmail").value.trim());

    const oldPass = document.getElementById("profOldPass").value;
    const newPass = document.getElementById("profNewPass").value;
    if (newPass) {
      fd.append("current_password", oldPass);
      fd.append("new_password", newPass);
    }

    if (fotoInput.files[0]) {
      fd.append("foto_profil", fotoInput.files[0]);
    } else if (document.getElementById("profClearFoto")?.checked) {
      fd.append("clear_foto", "true");
    }

    saveBtn.disabled = true;
    saveBtn.textContent = "Menyimpan...";

    try {
      const res = await fetch(apiUrl("/api/auth/profile"), {
        method: "PUT",
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      const result = await res.json();
      if (!res.ok || !result.success) {
        throw new Error(result.message || "Gagal memperbarui profil.");
      }

      sessionStorage.setItem("user", JSON.stringify(result.user));
      renderSidebar();
      updateDashboardGreeting();

      msgBox.className =
        "p-3 rounded-xl text-xs bg-emerald-50 text-emerald-800 border border-emerald-200";
      msgBox.textContent = result.message || "Profil berhasil diperbarui.";
      msgBox.classList.remove("hidden");

      setTimeout(closeModal, 700);
    } catch (err) {
      msgBox.className =
        "p-3 rounded-xl text-xs bg-red-50 text-red-700 border border-red-200";
      msgBox.textContent = err.message;
      msgBox.classList.remove("hidden");
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = "Simpan Profil";
    }
  };
}

/* ===== Ucapan Selamat Datang Dinamis di Dashboard ===== */
function updateDashboardGreeting() {
  const user = getLoggedInUser();
  const greetingEl =
    document.getElementById("dashboardGreeting") ||
    document.querySelector("main h1");

  if (!greetingEl) return;

  const isDashboardPage =
    window.location.pathname.includes("dashboard.html") ||
    document.getElementById("dashboardGreeting") !== null;

  if (isDashboardPage && user && user.nama) {
    greetingEl.textContent = `Selamat datang, ${user.nama}!`;
  }
}

/* ===== Sinkronisasi Data Profil dari Server Saat Sesi Aktif ===== */
async function syncUserProfile() {
  const token = sessionStorage.getItem("token");
  const path = window.location.pathname;
  const isProtectedPath =
    path.includes("/admin/") ||
    path.includes("/guru/") ||
    path.includes("/siswa/");

  if (!token) {
    if (isProtectedPath) {
      window.location.href = "../index.html";
    }
    return;
  }

  try {
    const res = await fetch(apiUrl("/api/auth/me"), {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const data = await res.json();
      if (data.success && data.user) {
        sessionStorage.setItem("user", JSON.stringify(data.user));
        if (data.user.kelompok) {
          sessionStorage.setItem("kelompok", data.user.kelompok.toLowerCase());
        }
        renderSidebar();
        updateDashboardGreeting();
      }
    } else if (res.status === 401 || res.status === 403) {
      sessionStorage.clear();
      if (isProtectedPath) {
        window.location.href = "../index.html";
      }
    }
  } catch (e) {
    // Abaikan jika server belum terjangkau
  }
}

/* ===== Login terhubung ke Backend API ===== */
async function handleLogin(e) {
  e.preventDefault();

  const form = e.target;
  const username = form.querySelector('input[type="text"]').value.trim();
  const password = form.querySelector('input[type="password"]').value;
  const button = form.querySelector('button[type="submit"]');

  const originalText = button.innerText;

  button.disabled = true;
  button.innerText = "Memproses...";

  try {
    const response = await fetch(apiUrl("/api/auth/login"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        username,
        password,
      }),
    });

    const result = await response.json();

    if (!response.ok || !result.success) {
      throw new Error(result.message || "Login gagal.");
    }

    // Simpan token dan identitas pengguna
    sessionStorage.setItem("token", result.token);
    sessionStorage.setItem("user", JSON.stringify(result.user));
    if (result.user.kelompok) {
      sessionStorage.setItem("kelompok", result.user.kelompok.toLowerCase());
    } else {
      sessionStorage.removeItem("kelompok");
    }

    // Arahkan pengguna berdasarkan role dari database
    const role = result.user.role;

    if (role === "admin") {
      location.href = "admin/dashboard.html";
    } else if (role === "guru") {
      location.href = "guru/dashboard.html";
    } else if (role === "siswa") {
      location.href = "siswa/dashboard.html";
    } else {
      throw new Error("Role pengguna tidak dikenali.");
    }
  } catch (error) {
    alert(error.message || "Tidak dapat terhubung ke server.");

    button.disabled = false;
    button.innerText = originalText;
  }
}

/* ===== Kuis dan pengumpulan proyek ===== */
function checkQuiz() {
  const s = document.querySelector("input[name=quiz]:checked"),
    r = document.getElementById("quizResult");
  r.classList.remove("hidden");
  if (!s) {
    r.className = "mt-4 p-4 rounded-lg bg-yellow-50 text-yellow-700 text-sm";
    r.textContent = "Pilih satu jawaban dulu.";
    return;
  }
  const ok = s.value === "b";
  r.className =
    "mt-4 p-4 rounded-lg text-sm " +
    (ok ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700");
  r.textContent = ok
    ? "Benar! digitalRead(pin) dipakai untuk membaca input digital."
    : "Belum tepat. Coba ingat lagi fungsi untuk membaca sensor.";
}
function handleSubmit(e) {
  e.preventDefault();
  const b = e.target.querySelector("button");
  b.innerText = "Mengirim...";
  setTimeout(() => {
    b.innerText = "Terkirim";
    b.disabled = true;
    b.classList.replace("bg-blue-600", "bg-green-600");
    document.getElementById("status").textContent = "Menunggu Penilaian";
    alert("Tugas terkirim. Status: Menunggu Penilaian.");
  }, 800);
}
renderSidebar();
updateDashboardGreeting();
syncUserProfile();

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => {
    renderSidebar();
    updateDashboardGreeting();
    // Pasang MutationObserver untuk auto-reinit animasi
    // setiap kali konten <main> berubah (konten dinamis)
    const mainEl = document.querySelector("main");
    if (mainEl && typeof MutationObserver !== "undefined") {
      let reinitTimer = null;
      const observer = new MutationObserver(() => {
        clearTimeout(reinitTimer);
        reinitTimer = setTimeout(() => {
          refreshLucideIcons();
          if (typeof window.reinitAnimations === "function") {
            window.reinitAnimations();
          }
        }, 80);
      });
      observer.observe(mainEl, { childList: true, subtree: true });
    }
  });
} /* ===== Data contoh dan CRUD generik (admin dan guru) ===== */
const TAHAP = [
  "Orientasi masalah",
  "Perencanaan proyek",
  "Pelaksanaan proyek",
  "Monitoring proyek",
  "Presentasi dan evaluasi",
];
const CFG = {
  materi: {
    title: "Kelola materi",
    desc: "Tambah, ubah, atau hapus materi pembelajaran",
    warn: "Hapus materi ini secara permanen?",
    fields: [
      { k: "judul", l: "Judul materi" },
      { k: "pert", l: "Pertemuan", t: "number" },
      { k: "tahap", l: "Tahap PjBL", opts: TAHAP },
      { k: "lvl", l: "Level kognitif", opts: ["C1-C2", "C3-C4", "C4-C6"] },
    ],
    rows: [
      {
        judul: "Pengenalan Mikrokontroler",
        pert: 1,
        tahap: TAHAP[0],
        lvl: "C1-C2",
      },
      {
        judul: "Input dan Output Digital",
        pert: 5,
        tahap: TAHAP[2],
        lvl: "C3-C4",
      },
    ],
  },
  proyek: {
    title: "Kelola proyek",
    desc: "Atur proyek PjBL dan batas waktu pengumpulan",
    warn: "Hapus proyek ini? Jika sudah ada submission siswa, data tersebut ikut terhapus.",
    fields: [
      { k: "judul", l: "Judul proyek" },
      { k: "batas", l: "Batas waktu", t: "date" },
      { k: "desk", l: "Deskripsi dan kebutuhan alat", t: "textarea" },
    ],
    rows: [
      {
        judul: "Smart Home Controller",
        batas: "2026-12-25",
        desk: "Kendali lampu otomatis. Alat: Arduino Uno, sensor, relay, LED.",
      },
    ],
  },
  guru: {
    title: "Data guru",
    desc: "Kelola akun guru",
    msg: "Akun dibuat. Username dan password awal dibuat otomatis.",
    warn: "Hapus akun guru ini? Pastikan tidak ada kelas, materi, atau proyek aktif yang terkait.",
    fields: [
      { k: "nama", l: "Nama" },
      { k: "nip", l: "NIP" },
      { k: "email", l: "Email", t: "email" },
      { k: "mapel", l: "Mata pelajaran" },
    ],
    rows: [
      {
        nama: "Wahyu",
        nip: "198000000000000000",
        email: "wahyu@sekolah.sch.id",
        mapel: "DPK TKJ",
      },
    ],
  },
  siswa: {
    title: "Data siswa",
    desc: "Kelola akun peserta didik",
    msg: "Akun dibuat. Username dan password awal dibuat otomatis.",
    warn: "Hapus akun siswa ini? Jawaban kuis, submission, dan nilainya ikut terhapus.",
    fields: [
      { k: "nama", l: "Nama" },
      { k: "nis", l: "NIS" },
      { k: "kelas", l: "Kelas", opts: ["X TKJ 1", "X TKJ 2"] },
    ],
    rows: [
      { nama: "Aryawangi", nis: "2024001", kelas: "X TKJ 2" },
      { nama: "Budi Santoso", nis: "2024002", kelas: "X TKJ 2" },
    ],
  },
};
function renderCrud(id, c) {
  const el = document.getElementById(id),
    rows = c.rows,
    today = new Date().toISOString().slice(0, 10);
  let ed = -1;
  const inp = (f) =>
    f.t === "toggle"
      ? `<label class="flex items-center gap-2 pt-1"><input type="checkbox" name="${f.k}" class="w-5 h-5"> ${f.tl}</label>`
      : f.t === "textarea"
        ? `<textarea name="${f.k}" required rows="2" class="field"></textarea>`
        : f.opts
          ? `<select name="${f.k}" class="field bg-white">${f.opts.map((o) => `<option>${o}</option>`).join("")}</select>`
          : `<input name="${f.k}" type="${f.t || "text"}" required class="field">`;
  function draw() {
    el.innerHTML = `<div class="flex justify-between items-center mb-6"><div><h1 class="text-3xl font-bold text-gray-800">${c.title}</h1><p class="text-gray-500">${c.desc}</p></div><button id="add" class="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm">Tambah</button></div>
  <div id="frm" class="hidden bg-white rounded-xl shadow p-5 mb-6 max-w-3xl"><form class="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">${c.fields.map((f) => `<div class="${f.t === "textarea" ? "md:col-span-2" : ""}"><label class="block text-xs font-bold text-gray-500 mb-1">${f.l}</label>${inp(f)}</div>`).join("")}<p id="err" class="md:col-span-2 text-red-600 text-xs"></p><div class="md:col-span-2 flex gap-2"><button class="bg-blue-600 text-white px-4 py-2 rounded-lg">Simpan</button><button type="button" id="cancel" class="px-4 py-2 border rounded-lg">Batal</button></div></form></div>
  <div class="bg-white rounded-xl shadow overflow-x-auto"><table class="w-full text-sm"><thead class="bg-gray-50 text-left text-gray-500"><tr>${c.fields.map((f) => `<th class="p-3">${f.l}</th>`).join("")}<th></th></tr></thead><tbody class="divide-y">${rows.map((r, i) => `<tr>${c.fields.map((f) => `<td class="p-3">${r[f.k]}</td>`).join("")}<td class="p-3 text-right whitespace-nowrap"><button data-e="${i}" class="text-blue-600 mr-3">Ubah</button><button data-d="${i}" class="text-red-600">Hapus</button></td></tr>`).join("")}</tbody></table></div>`;
    const frm = el.querySelector("#frm"),
      form = frm.querySelector("form");
    el.querySelector("#add").onclick = () => {
      ed = -1;
      form.reset();
      frm.classList.remove("hidden");
    };
    el.querySelector("#cancel").onclick = () => frm.classList.add("hidden");
    el.querySelectorAll("[data-e]").forEach(
      (b) =>
        (b.onclick = () => {
          ed = +b.dataset.e;
          frm.classList.remove("hidden");
          c.fields.forEach((f) =>
            f.t === "toggle"
              ? (form.elements[f.k].checked = rows[ed][f.k] === f.on)
              : (form.elements[f.k].value = rows[ed][f.k]),
          );
        }),
    );
    el.querySelectorAll("[data-d]").forEach(
      (b) =>
        (b.onclick = () => {
          if (confirm(c.warn)) {
            rows.splice(+b.dataset.d, 1);
            draw();
          }
        }),
    );
    form.onsubmit = (e) => {
      e.preventDefault();
      const o = Object.fromEntries(new FormData(form));
      c.fields.forEach((f) => {
        if (f.t === "toggle")
          o[f.k] = form.elements[f.k].checked ? f.on : f.off;
      });
      if (c.fields.some((f) => f.t === "date" && o[f.k] < today)) {
        form.querySelector("#err").textContent =
          "Batas waktu tidak boleh sebelum hari ini.";
        return;
      }
      if (ed >= 0) rows[ed] = o;
      else {
        rows.push(o);
        if (c.msg) alert(c.msg);
      }
      draw();
    };
  }
  draw();

  // Reinit animasi setelah konten CRUD dirender
  if (typeof window.reinitAnimations === "function") {
    setTimeout(window.reinitAnimations, 60);
  }
}
CFG.materi.fields[3].opts = ["C1-C2", "C2-C3", "C3-C4", "C4-C6"];
CFG.materi.rows.splice(
  0,
  CFG.materi.rows.length,
  {
    judul: "Pengenalan Mikrokontroler",
    pert: 1,
    tahap: TAHAP[0],
    lvl: "C1-C2",
  },
  { judul: "Pengenalan Arduino Uno", pert: 2, tahap: TAHAP[0], lvl: "C1-C2" },
  { judul: "Instalasi Arduino IDE", pert: 3, tahap: TAHAP[0], lvl: "C2-C3" },
  {
    judul: "Struktur Dasar Program Arduino",
    pert: 4,
    tahap: TAHAP[1],
    lvl: "C2-C3",
  },
  { judul: "Input dan Output Digital", pert: 5, tahap: TAHAP[2], lvl: "C3-C4" },
  { judul: "Sensor dan Aktuator", pert: 6, tahap: TAHAP[2], lvl: "C3-C4" },
  {
    judul: "Project Arduino Sederhana",
    pert: 7,
    tahap: TAHAP[3],
    lvl: "C4-C6",
  },
  { judul: "Presentasi dan Evaluasi", pert: 8, tahap: TAHAP[4], lvl: "C4-C6" },
);
CFG.proyek.rows.push(
  {
    judul: "Lampu LED Berkedip",
    batas: "2026-10-30",
    desk: "Latihan output digital. Alat: Arduino Uno, LED, resistor.",
  },
  {
    judul: "Lampu Lalu Lintas Mini",
    batas: "2027-01-10",
    desk: "Lampu lalu lintas tiga warna dengan program Arduino IDE. Alat: Arduino Uno, 3 LED, resistor.",
  },
);

CFG.guru.rows.push(
  {
    nama: "Siti Rahmawati",
    nip: "198500000000000001",
    email: "siti@sekolah.sch.id",
    mapel: "Jaringan Dasar",
  },
  {
    nama: "Dedi Prasetyo",
    nip: "199000000000000002",
    email: "dedi@sekolah.sch.id",
    mapel: "Administrasi Sistem Jaringan",
  },
);
CFG.siswa.rows.push(
  { nama: "Siti Aminah", nis: "2024003", kelas: "X TKJ 2" },
  { nama: "Rizky Pratama", nis: "2024004", kelas: "X TKJ 2" },
  { nama: "Dewi Lestari", nis: "2024005", kelas: "X TKJ 1" },
  { nama: "Fajar Nugroho", nis: "2024006", kelas: "X TKJ 1" },
  { nama: "Nadia Putri", nis: "2024007", kelas: "X TKJ 1" },
  { nama: "Bagas Saputra", nis: "2024008", kelas: "X TKJ 2" },
);
CFG.kelas = {
  title: "Data kelas",
  desc: "Kelola kelas dan kelompok penelitian (eksperimen atau kontrol)",
  warn: "Hapus kelas ini? Siswa di kelas ini akan kehilangan keterkaitan kelas.",
  fields: [
    { k: "nama", l: "Nama kelas" },
    { k: "kelompok", l: "Kelompok", opts: ["Eksperimen", "Kontrol"] },
    { k: "guru", l: "Guru Wali" },
    { k: "mapel", l: "Mata pelajaran" },
    { k: "jml", l: "Jumlah siswa", t: "number" },
  ],
  rows: [
    {
      nama: "X TKJ 1",
      kelompok: "Kontrol",
      guru: "Wahyu",
      mapel: "DPK TKJ",
      jml: 30,
    },
    {
      nama: "X TKJ 2",
      kelompok: "Eksperimen",
      guru: "Wahyu",
      mapel: "DPK TKJ",
      jml: 30,
    },
  ],
};
CFG.siswa.fields[2].opts = ["X TKJ 1 (Kontrol)", "X TKJ 2 (Eksperimen)"];
CFG.siswa.rows.forEach(
  (r) =>
    (r.kelas =
      r.kelas === "X TKJ 1" ? "X TKJ 1 (Kontrol)" : "X TKJ 2 (Eksperimen)"),
);

CFG.kelas = {
  title: "Data kelas",
  desc: "Kelola kelas sebagai pembeda kelompok belajar",
  warn: "Hapus kelas ini? Siswa di kelas ini akan kehilangan keterkaitan kelas.",
  fields: [
    { k: "nama", l: "Nama kelas" },
    { k: "guru", l: "Guru Wali" },
    { k: "mapel", l: "Mata pelajaran" },
    { k: "jml", l: "Jumlah siswa", t: "number" },
  ],
  rows: [
    { nama: "X TKJ 1", guru: "Wahyu", mapel: "DPK TKJ", jml: 30 },
    { nama: "X TKJ 2", guru: "Wahyu", mapel: "DPK TKJ", jml: 30 },
  ],
};
CFG.siswa.fields = [
  { k: "nama", l: "Nama" },
  { k: "nis", l: "NIS" },
  { k: "kelas", l: "Kelas", opts: ["X TKJ 1", "X TKJ 2"] },
  {
    k: "kelompok",
    l: "Kelompok penelitian",
    t: "toggle",
    tl: "Eksperimen (akses penuh LMS). Nonaktif = Kontrol (hanya tes)",
    on: "Eksperimen",
    off: "Kontrol",
  },
];
CFG.siswa.rows.splice(
  0,
  CFG.siswa.rows.length,
  {
    nama: "Aryawangi",
    nis: "2024001",
    kelas: "X TKJ 2",
    kelompok: "Eksperimen",
  },
  {
    nama: "Budi Santoso",
    nis: "2024002",
    kelas: "X TKJ 2",
    kelompok: "Eksperimen",
  },
  {
    nama: "Siti Aminah",
    nis: "2024003",
    kelas: "X TKJ 2",
    kelompok: "Eksperimen",
  },
  {
    nama: "Rizky Pratama",
    nis: "2024004",
    kelas: "X TKJ 2",
    kelompok: "Eksperimen",
  },
  {
    nama: "Dewi Lestari",
    nis: "2024005",
    kelas: "X TKJ 1",
    kelompok: "Kontrol",
  },
  {
    nama: "Fajar Nugroho",
    nis: "2024006",
    kelas: "X TKJ 1",
    kelompok: "Kontrol",
  },
  {
    nama: "Nadia Putri",
    nis: "2024007",
    kelas: "X TKJ 1",
    kelompok: "Kontrol",
  },
  {
    nama: "Bagas Saputra",
    nis: "2024008",
    kelas: "X TKJ 2",
    kelompok: "Eksperimen",
  },
);
/* ===== Pembatasan akses siswa kelompok kontrol ===== */
(function () {
  const sb = document.getElementById("sidebar");
  if (
    !sb ||
    sb.dataset.role ||
    sessionStorage.getItem("kelompok") !== "kontrol"
  )
    return;
  const p = location.pathname.split("/").pop().replace(".html", "");
  if (!["tes", "nilai", "tentang"].includes(p)) {
    location.replace("tes.html");
    return;
  }
  if (p === "nilai") {
    document.querySelectorAll("tbody tr").forEach((r) => {
      if (/Proyek|formatif|Nilai akhir/.test(r.textContent)) r.remove();
    });
    document.querySelectorAll("main > div.p-5").forEach((d) => d.remove());
  }
})();
//
// INTEGRASI HALAMAN DATA GURU DENGAN MYSQL
//

async function initGuruPage() {
  const container = document.getElementById("crud");

  if (!container) {
    console.error("Elemen #crud tidak ditemukan.");
    return;
  }

  const API = apiUrl("/api/admin/guru");
  const token = sessionStorage.getItem("token");

  if (!token) {
    window.location.href = "../index.html";
    return;
  }

  let guruData = [];

  // Mencegah HTML dari input pengguna merusak tampilan
  function escapeHTML(value) {
    return String(value ?? "").replace(
      /[&<>"']/g,
      (char) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#039;",
        })[char],
    );
  }

  // Fungsi komunikasi dengan backend
  async function request(url, method = "GET", body = null) {
    const isFormData = body instanceof FormData;
    const options = {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
      },
    };

    if (body) {
      if (!isFormData) {
        options.headers["Content-Type"] = "application/json";
        options.body = JSON.stringify(body);
      } else {
        options.body = body;
      }
    }

    const response = await fetch(url, options);
    const result = await response.json().catch(() => ({}));

    if (response.status === 401 || response.status === 403) {
      alert("Sesi berakhir atau akses ditolak. Silakan login kembali.");
      sessionStorage.clear();
      window.location.href = "../index.html";
      throw new Error("Akses ditolak.");
    }

    if (!response.ok) {
      throw new Error(result.message || "Terjadi kesalahan pada server.");
    }

    return result;
  }

  // Mengambil data Guru dari database
  async function loadGuru() {
    try {
      container.innerHTML = "<p>Memuat data Guru...</p>";

      const result = await request(API);
      guruData = Array.isArray(result)
        ? result
        : result.data || result.guru || [];

      renderPage();
    } catch (error) {
      container.innerHTML = `
        <p style="color:red;">Gagal mengambil data: ${escapeHTML(error.message)}</p>
        <button type="button" id="retryGuru">Coba Lagi</button>
      `;
    }
  }

  // Tampilan utama halaman Guru
  function renderPage() {
    container.innerHTML = `
      <div style="margin-bottom:20px;">
        <h2>Data Guru</h2>
        <p>Kelola data dan akun Guru Ardu-Labs.</p>
       <button type="button" id="showAddGuru"
  class="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm">
  + Tambah Guru
</button>

<button type="button" id="refreshGuru"
  class="px-4 py-2 border rounded-lg text-sm hover:bg-gray-50">
  Refresh
</button>
      </div>

    <div id="guruFormArea"
  class="hidden bg-white rounded-xl shadow p-5 mb-6 max-w-3xl border border-blue-100">
        <h3 id="guruFormTitle">Tambah Guru</h3>

       
<form id="guruForm" class="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
  <input type="hidden" id="guruId">

  <div>
    <label class="block text-xs font-bold text-gray-600 mb-2">
      Nama Guru
    </label>
    <input type="text" id="guruNama" required
      class="w-full border border-blue-300 rounded-lg px-3 py-2 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100">
  </div>

  <div>
    <label class="block text-xs font-bold text-gray-600 mb-2">
      NIP
    </label>
    <input type="text" id="guruNip" required
      class="w-full border border-blue-300 rounded-lg px-3 py-2 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100">
  </div>

  <div>
    <label class="block text-xs font-bold text-gray-600 mb-2">
      Email
    </label>
    <input type="email" id="guruEmail"
      class="w-full border border-blue-300 rounded-lg px-3 py-2 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100">
  </div>

  <div>
    <label class="block text-xs font-bold text-gray-600 mb-2">
      Mata Pelajaran
    </label>
    <div class="flex gap-2">
      <select id="guruMapelSelect"
        class="w-full border border-blue-300 rounded-lg px-3 py-2 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100 bg-white">
        <option value="">-- Pilih Mata Pelajaran --</option>
      </select>
      <button type="button" id="btnShowNewMapel"
        class="shrink-0 px-3 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold rounded-lg border border-blue-200">
        + Baru
      </button>
    </div>
    <div id="newMapelBox" class="hidden flex gap-2 mt-2">
      <input type="text" id="guruMapelNew" placeholder="Ketik nama mapel baru..."
        class="w-full border border-blue-300 rounded-lg px-3 py-1.5 text-sm outline-none focus:border-blue-600">
      <button type="button" id="btnSaveNewMapel"
        class="shrink-0 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg">
        Tambah
      </button>
    </div>
    <input type="hidden" id="guruMapel" required>
  </div>

  <div id="guruEditExtras" class="hidden md:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-blue-100">
    <div>
      <label class="block text-xs font-bold text-gray-600 mb-2">
        Foto Profil Guru (Opsional)
      </label>
      <input type="file" id="guruFoto" accept="image/*"
        class="w-full border border-blue-200 rounded-lg px-3 py-1.5 text-xs bg-white">
      <div id="guruFotoCurrent" class="hidden mt-1.5 flex items-center justify-between text-xs text-blue-700 bg-blue-50 px-3 py-1.5 rounded-lg">
        <a id="guruFotoLink" href="#" target="_blank" rel="noopener noreferrer" class="underline">Lihat foto saat ini</a>
        <label class="inline-flex items-center gap-1 text-red-600 cursor-pointer">
          <input type="checkbox" id="guruClearFoto"> Hapus foto
        </label>
      </div>
    </div>
    <div>
      <label class="block text-xs font-bold text-gray-600 mb-2">
        Reset Password Baru (Opsional)
      </label>
      <input type="password" id="guruPassword" placeholder="Kosongkan jika tidak diubah"
        class="w-full border border-blue-300 rounded-lg px-3 py-2 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100">
    </div>
  </div>

  <div class="md:col-span-2 flex gap-2 mt-2">
    <button type="submit" id="guruSubmit"
      class="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-5 py-2 rounded-lg transition">
      Simpan
    </button>

    <button type="button" id="cancelGuru"
      class="bg-red-600 hover:bg-red-700 text-white font-semibold px-5 py-2 rounded-lg transition">
      Batal
    </button>
  </div>
</form>

      </div>

      <div style="overflow-x:auto;">
        <table border="1" cellpadding="10" cellspacing="0"
          style="width:100%; border-collapse:collapse;">
          <thead>
            <tr>
              <th>No</th>
              <th>Nama</th>
              <th>NIP</th>
              <th>Email</th>
              <th>Mata Pelajaran</th>
              <th>Username</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody id="guruTableBody"></tbody>
        </table>
      </div>
    `;

    renderTable();
  }

  // Menampilkan data Guru dalam tabel
  function renderTable() {
    const tbody = document.getElementById("guruTableBody");

    if (!guruData.length) {
      tbody.innerHTML = `
        <tr>
          <td colspan="7" style="text-align:center;">
            Belum ada data Guru.
          </td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = guruData
      .map((guru, index) => {
        const gFoto = guru.foto_profil ? apiUrl(guru.foto_profil) : null;
        const avatarHtml = gFoto
          ? `<img src="${escapeHTML(gFoto)}" alt="" class="w-8 h-8 rounded-full object-cover inline-block mr-2 border">`
          : `<span class="w-8 h-8 rounded-full bg-blue-50 text-blue-600 inline-flex items-center justify-center mr-2 text-xs font-bold">👨‍🏫</span>`;
        return `
      <tr>
        <td>${index + 1}</td>
        <td><div class="flex items-center">${avatarHtml}<span>${escapeHTML(guru.nama)}</span></div></td>
        <td>${escapeHTML(guru.nip)}</td>
        <td>${escapeHTML(guru.email || "-")}</td>
        <td>${escapeHTML(guru.mapel || "-")}</td>
        <td>${escapeHTML(guru.username)}</td>
        <td class="p-3 text-right whitespace-nowrap">
          <button type="button" data-edit="${guru.id}"
            class="text-blue-600 hover:text-blue-800 mr-3 font-medium">
            Ubah
          </button>

          <button type="button" data-delete="${guru.id}"
            class="text-red-600 hover:text-red-800 font-medium">
            Hapus
          </button>
        </td>
      </tr>
    `;
      })
      .join("");
  }

  // Membuka form tambah atau edit
  function openForm(guru = null) {
    const area = document.getElementById("guruFormArea");
    const form = document.getElementById("guruForm");

    form.reset();

    document.getElementById("guruId").value = guru?.id || "";
    document.getElementById("guruNama").value = guru?.nama || "";
    document.getElementById("guruNip").value = guru?.nip || "";
    document.getElementById("guruEmail").value = guru?.email || "";
    document.getElementById("guruMapel").value = guru?.mapel || "";

    const extras = document.getElementById("guruEditExtras");
    const fotoCur = document.getElementById("guruFotoCurrent");
    const fotoLink = document.getElementById("guruFotoLink");
    const clearFoto = document.getElementById("guruClearFoto");
    if (clearFoto) clearFoto.checked = false;
    if (guru) {
      extras.classList.remove("hidden");
      if (guru.foto_profil) {
        fotoLink.href = apiUrl(guru.foto_profil);
        fotoCur.classList.remove("hidden");
      } else {
        fotoCur.classList.add("hidden");
      }
    } else {
      extras.classList.add("hidden");
      fotoCur.classList.add("hidden");
    }

    document.getElementById("guruFormTitle").textContent = guru
      ? "Edit Data Guru"
      : "Tambah Guru";

    document.getElementById("guruSubmit").textContent = guru
      ? "Simpan Perubahan"
      : "Tambah Guru";

    area.classList.remove("hidden");
    area.scrollIntoView({ behavior: "smooth" });
  }

  // Menutup form
  function closeForm() {
    document.getElementById("guruFormArea").classList.add("hidden");
    document.getElementById("guruForm").reset();
  }

  // Event tombol tambah, refresh, edit, hapus, dan batal
  container.addEventListener("click", async (event) => {
    const button = event.target.closest("button");

    if (!button) return;

    if (button.id === "showAddGuru") {
      openForm();
      return;
    }

    if (button.id === "refreshGuru" || button.id === "retryGuru") {
      await loadGuru();
      return;
    }

    if (button.id === "cancelGuru") {
      closeForm();
      return;
    }

    if (button.dataset.edit) {
      const guru = guruData.find(
        (item) => String(item.id) === button.dataset.edit,
      );

      if (guru) openForm(guru);
      return;
    }

    if (button.dataset.delete) {
      const id = button.dataset.delete;
      const guru = guruData.find((item) => String(item.id) === id);

      if (!guru) return;

      const yakin = confirm(
        `Yakin ingin menghapus akun Guru ${guru.nama}?\n\n` +
          "Data akun Guru akan dihapus. Relasi kelas dan materi yang " +
          "menggunakan akun ini akan dikosongkan sesuai aturan database.",
      );

      if (!yakin) return;

      try {
        await request(`${API}/${id}`, "DELETE");
        alert("Data Guru berhasil dihapus.");
        await loadGuru();
      } catch (error) {
        alert("Gagal menghapus Guru: " + error.message);
      }
    }
  });

  // Proses tambah dan edit Guru
  container.addEventListener("submit", async (event) => {
    if (event.target.id !== "guruForm") return;

    event.preventDefault();

    const id = document.getElementById("guruId").value;

    const payload = {
      nama: document.getElementById("guruNama").value.trim(),
      nip: document.getElementById("guruNip").value.trim(),
      email: document.getElementById("guruEmail").value.trim() || null,
      mapel: document.getElementById("guruMapel").value.trim(),
    };

    if (!payload.nama || !payload.nip || !payload.mapel) {
      alert("Nama, NIP, dan mata pelajaran wajib diisi.");
      return;
    }

    const submitButton = document.getElementById("guruSubmit");
    submitButton.disabled = true;

    try {
      if (id) {
        const fd = new FormData();
        fd.append("nama", payload.nama);
        fd.append("nip", payload.nip);
        fd.append("email", payload.email || "");
        fd.append("mapel", payload.mapel);
        const fotoFile = document.getElementById("guruFoto")?.files[0];
        const newPass = document.getElementById("guruPassword")?.value || "";
        const clearFoto = document.getElementById("guruClearFoto")?.checked;
        if (fotoFile) fd.append("foto_profil", fotoFile);
        else if (clearFoto) fd.append("clear_foto", "true");
        if (newPass) fd.append("password", newPass);

        await request(`${API}/${id}`, "PUT", fd);
        alert("Data Guru berhasil diperbarui.");
      } else {
        const result = await request(API, "POST", payload);

        const username =
          result.username || result.data?.username || result.guru?.username;

        const password =
          result.password_awal ||
          result.data?.password_awal ||
          result.guru?.password_awal;

        if (username && password) {
          alert(
            "Guru berhasil ditambahkan!\n\n" +
              `Username: ${username}\n` +
              `Password awal: ${password}\n\n` +
              "Simpan informasi login ini.",
          );
        } else {
          alert("Guru berhasil ditambahkan.");
        }
      }

      closeForm();
      await loadGuru();
    } catch (error) {
      alert("Gagal menyimpan data: " + error.message);
    } finally {
      submitButton.disabled = false;
    }
  });

  // Mulai halaman
  await loadGuru();
}

/* 
   API MANAJEMEN DATA SISWA
 */

async function initSiswaPage() {
  const API = apiUrl("/api/admin/siswa");
  const CLASS_API = apiUrl("/api/admin/kelas");

  const container = document.getElementById("crud");
  const token = sessionStorage.getItem("token");

  if (!container) {
    console.error("Elemen #crud tidak ditemukan.");
    return;
  }

  if (!token) {
    location.href = "../index.html";
    return;
  }

  // Mencegah pemasangan event listener berulang
  if (container.dataset.initialized === "true") return;
  container.dataset.initialized = "true";

  let siswaList = [];
  let kelasList = [];
  let modeForm = "tambah";

  // Mengamankan teks sebelum dimasukkan ke HTML
  function escapeHTML(value) {
    return String(value ?? "").replace(
      /[&<>"']/g,
      (char) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#039;",
        })[char],
    );
  }

  // Helper komunikasi API
  async function request(url, options = {}) {
    const isFormData = options.body instanceof FormData;
    const response = await fetch(url, {
      ...options,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(options.body && !isFormData
          ? {
              "Content-Type": "application/json",
            }
          : {}),
        ...options.headers,
      },
    });

    const result = await response.json().catch(() => ({
      success: false,
      message: "Respons server tidak valid.",
    }));

    if (response.status === 401 || response.status === 403) {
      sessionStorage.clear();
      location.href = "../index.html";
      throw new Error("Sesi login berakhir. Silakan login kembali.");
    }

    if (!response.ok || result.success === false) {
      throw new Error(result.message || "Terjadi kesalahan pada server.");
    }

    return result;
  }

  function showMessage(message, type = "error") {
    const color =
      type === "success"
        ? "bg-green-100 text-green-700 border-green-300"
        : "bg-red-100 text-red-700 border-red-300";

    const messageBox = document.getElementById("siswa-message");

    if (messageBox) {
      messageBox.innerHTML = `
                <div class="border rounded-lg p-3 ${color}">
                    ${escapeHTML(message)}
                </div>
            `;
    } else {
      alert(message);
    }
  }

  function getKelasOptions(selectedId = "") {
    return kelasList
      .map(
        (kelas) => `
            <option
                value="${kelas.id}"
                ${String(kelas.id) === String(selectedId) ? "selected" : ""}
            >
                ${escapeHTML(kelas.nama)} - ${escapeHTML(kelas.kelompok)}
            </option>
        `,
      )
      .join("");
  }

  function renderPage() {
    container.innerHTML = `
            <div class="space-y-6">

                <!-- HEADER -->
                <div class="flex flex-col sm:flex-row sm:items-center
                            sm:justify-between gap-4">
                    <div>
                        <h1 class="text-2xl font-bold text-gray-800">
                            Data Siswa
                        </h1>
                        <p class="text-sm text-gray-500 mt-1">
                            Kelola akun, identitas, dan kelas siswa Ardu-Labs.
                        </p>
                    </div>

                    <button
                        id="btn-tambah-siswa"
                        class="bg-blue-600 hover:bg-blue-700 text-white
                               px-4 py-2 rounded-lg text-sm font-medium
                               transition">
                        + Tambah Siswa
                    </button>
                </div>

                <!-- PESAN -->
                <div id="siswa-message"></div>

                <!-- FORM -->
                <div id="siswa-form-wrapper" class="hidden">
                    <div class="bg-white border border-gray-200
                                rounded-xl shadow-sm p-5">

                        <div class="flex items-center justify-between mb-5">
                            <h2 id="siswa-form-title"
                                class="text-lg font-semibold text-gray-800">
                                Tambah Siswa
                            </h2>

                            <button
                                type="button"
                                id="btn-tutup-form"
                                class="text-gray-400 hover:text-gray-700
                                       text-xl">
                                &times;
                            </button>
                        </div>

                        <form id="form-siswa" class="space-y-4">
                            <input type="hidden" id="siswa-id">

                            <div>
                                <label class="block text-sm font-medium
                                              text-gray-700 mb-1">
                                    Nama Siswa
                                </label>
                                <input
                                    type="text"
                                    id="siswa-nama"
                                    required
                                    maxlength="150"
                                    placeholder="Masukkan nama lengkap siswa"
                                    class="w-full border border-blue-300
                                           rounded-lg px-3 py-2 text-sm
                                           focus:outline-none
                                           focus:border-blue-600
                                           focus:ring-2 focus:ring-blue-100">
                            </div>

                            <div>
                                <label class="block text-sm font-medium
                                              text-gray-700 mb-1">
                                    NIS
                                </label>
                                <input
                                    type="text"
                                    id="siswa-nis"
                                    required
                                    maxlength="30"
                                    placeholder="Masukkan NIS siswa"
                                    class="w-full border border-blue-300
                                           rounded-lg px-3 py-2 text-sm
                                           focus:outline-none
                                           focus:border-blue-600
                                           focus:ring-2 focus:ring-blue-100">
                            </div>

                            <div>
                                <label class="block text-sm font-medium
                                              text-gray-700 mb-1">
                                    Kelas
                                </label>
                                <select
                                    id="siswa-kelas"
                                    required
                                    class="w-full border border-blue-300
                                           rounded-lg px-3 py-2 text-sm
                                           bg-white focus:outline-none
                                           focus:border-blue-600
                                           focus:ring-2 focus:ring-blue-100">
                                    <option value="">
                                        Pilih kelas siswa
                                    </option>
                                    ${getKelasOptions()}
                                </select>
                            </div>

                            <div>
                                <label class="block text-sm font-medium
                                              text-gray-700 mb-1">
                                    Kelompok
                                </label>
                                <input
                                    type="text"
                                    id="siswa-kelompok"
                                    readonly
                                    placeholder="Otomatis mengikuti kelas"
                                    class="w-full border border-gray-200
                                           bg-gray-100 rounded-lg px-3 py-2
                                           text-sm text-gray-600">
                                <p class="text-xs text-gray-400 mt-1">
                                    Kelompok mengikuti pengaturan kelas.
                                </p>
                            </div>

                            <div id="siswa-edit-extras" class="hidden space-y-4 pt-3 border-t border-gray-100">
                                <div>
                                    <label class="block text-sm font-medium text-gray-700 mb-1">
                                        Email Siswa (Opsional)
                                    </label>
                                    <input
                                        type="email"
                                        id="siswa-email"
                                        placeholder="nama@email.com"
                                        class="w-full border border-blue-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100">
                                </div>
                                <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <label class="block text-sm font-medium text-gray-700 mb-1">
                                            Foto Profil Siswa (Opsional)
                                        </label>
                                        <input type="file" id="siswa-foto" accept="image/*"
                                            class="w-full border border-blue-200 rounded-lg px-3 py-1.5 text-xs bg-white">
                                        <div id="siswa-foto-current" class="hidden mt-1.5 flex items-center justify-between text-xs text-blue-700 bg-blue-50 px-3 py-1.5 rounded-lg">
                                            <a id="siswa-foto-link" href="#" target="_blank" rel="noopener noreferrer" class="underline">Lihat foto saat ini</a>
                                            <label class="inline-flex items-center gap-1 text-red-600 cursor-pointer">
                                                <input type="checkbox" id="siswa-clear-foto"> Hapus foto
                                            </label>
                                        </div>
                                    </div>
                                    <div>
                                        <label class="block text-sm font-medium text-gray-700 mb-1">
                                            Reset Password Baru (Opsional)
                                        </label>
                                        <input
                                            type="password"
                                            id="siswa-password"
                                            placeholder="Kosongkan jika tidak diubah"
                                            class="w-full border border-blue-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100">
                                    </div>
                                </div>
                            </div>

                            <div id="siswa-form-info"
                                 class="text-xs text-gray-500">
                            </div>

                            <div class="flex flex-wrap gap-2 pt-2">
                                <button
                                    type="submit"
                                    id="btn-simpan-siswa"
                                    class="bg-blue-600 hover:bg-blue-700
                                           text-white px-5 py-2 rounded-lg
                                           text-sm font-medium">
                                    Simpan
                                </button>

                                <button
                                    type="button"
                                    id="btn-batal-siswa"
                                    class="bg-red-600 hover:bg-red-700
                                           text-white px-5 py-2 rounded-lg
                                           text-sm font-medium">
                                    Batal
                                </button>
                            </div>
                        </form>
                    </div>
                </div>

                <!-- TABEL -->
                <div class="bg-white border border-gray-200
                            rounded-xl shadow-sm overflow-hidden">

                    <div class="p-5 border-b border-gray-100
                                flex flex-col sm:flex-row
                                sm:items-center sm:justify-between gap-3">
                        <div>
                            <h2 class="font-semibold text-gray-800">
                                Daftar Siswa
                            </h2>
                            <p class="text-sm text-gray-500 mt-1">
                                Total siswa:
                                <span id="total-siswa"
                                      class="font-semibold text-blue-600">
                                    0
                                </span>
                            </p>
                        </div>

                        <input
                            type="search"
                            id="cari-siswa"
                            placeholder="Cari nama atau NIS..."
                            class="border border-blue-300 rounded-lg
                                   px-3 py-2 text-sm w-full sm:w-64
                                   focus:outline-none focus:border-blue-600
                                   focus:ring-2 focus:ring-blue-100">
                    </div>

                    <div class="overflow-x-auto">
                        <table class="w-full text-sm text-left">
                            <thead class="bg-gray-50 text-gray-600">
                                <tr>
                                    <th class="p-3">No</th>
                                    <th class="p-3">Nama Siswa</th>
                                    <th class="p-3">NIS</th>
                                    <th class="p-3">Kelas</th>
                                    <th class="p-3">Kelompok</th>
                                    <th class="p-3">Username</th>
                                    <th class="p-3 text-right">Aksi</th>
                                </tr>
                            </thead>

                            <tbody id="siswa-table-body">
                                <tr>
                                    <td colspan="7"
                                        class="p-6 text-center text-gray-400">
                                        Memuat data siswa...
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        `;

    renderTable();
  }

  function renderTable(keyword = "") {
    const tbody = document.getElementById("siswa-table-body");
    const total = document.getElementById("total-siswa");

    if (!tbody || !total) return;

    const search = keyword.toLowerCase().trim();

    const filtered = siswaList.filter((siswa) => {
      return [
        siswa.nama,
        siswa.nis,
        siswa.kelas,
        siswa.kelompok,
        siswa.username,
      ].some((value) =>
        String(value ?? "")
          .toLowerCase()
          .includes(search),
      );
    });

    total.textContent = siswaList.length;

    if (filtered.length === 0) {
      tbody.innerHTML = `
                <tr>
                    <td colspan="7"
                        class="p-6 text-center text-gray-400">
                        ${
                          siswaList.length === 0
                            ? "Belum ada data siswa."
                            : "Data siswa tidak ditemukan."
                        }
                    </td>
                </tr>
            `;
      return;
    }

    tbody.innerHTML = filtered
      .map((siswa, index) => {
        const sFoto = siswa.foto_profil ? apiUrl(siswa.foto_profil) : null;
        const sAvatar = sFoto
          ? `<img src="${escapeHTML(sFoto)}" alt="" class="w-8 h-8 rounded-full object-cover inline-block mr-2 border">`
          : `<span class="w-8 h-8 rounded-full bg-blue-50 text-blue-600 inline-flex items-center justify-center mr-2 text-xs font-bold">👨‍🎓</span>`;
        return `
            <tr class="border-t border-gray-100 hover:bg-blue-50/40">
                <td class="p-3 text-gray-500">${index + 1}</td>

                <td class="p-3 font-medium text-gray-800">
                    <div class="flex items-center">${sAvatar}<span>${escapeHTML(siswa.nama)}</span></div>
                </td>

                <td class="p-3">
                    ${escapeHTML(siswa.nis)}
                </td>

                <td class="p-3">
                    ${escapeHTML(siswa.kelas || "Belum diatur")}
                </td>

                <td class="p-3">
                    <span class="inline-block px-2 py-1 rounded-md
                        text-xs font-medium
                        ${
                          siswa.kelompok === "Eksperimen"
                            ? "bg-blue-100 text-blue-700"
                            : siswa.kelompok === "Kontrol"
                              ? "bg-orange-100 text-orange-700"
                              : "bg-gray-100 text-gray-600"
                        }">
                        ${escapeHTML(siswa.kelompok || "Belum diatur")}
                    </span>
                </td>

                <td class="p-3 text-gray-600">
                    ${escapeHTML(siswa.username)}
                </td>

                <td class="p-3 text-right whitespace-nowrap">
                    <button
                        type="button"
                        data-action="edit"
                        data-id="${siswa.id}"
                        class="text-blue-600 hover:text-blue-800
                               font-medium mr-3">
                        Ubah
                    </button>

                    <button
                        type="button"
                        data-action="delete"
                        data-id="${siswa.id}"
                        class="text-red-600 hover:text-red-800
                               font-medium">
                        Hapus
                    </button>
                </td>
            </tr>
        `;
      })
      .join("");
  }

  async function loadSiswa() {
    try {
      const result = await request(API);
      siswaList = result.data || [];
      renderTable(document.getElementById("cari-siswa")?.value || "");
    } catch (error) {
      console.error(error);
      showMessage(error.message);
    }
  }

  async function loadKelas() {
    try {
      const result = await request(CLASS_API);
      kelasList = result.data || [];
    } catch (error) {
      console.error(error);
      throw error;
    }
  }

  function openForm(mode, siswa = null) {
    modeForm = mode;

    const wrapper = document.getElementById("siswa-form-wrapper");
    const form = document.getElementById("form-siswa");

    form.reset();

    document.getElementById("siswa-id").value = siswa?.id || "";

    document.getElementById("siswa-nama").value = siswa?.nama || "";

    document.getElementById("siswa-nis").value = siswa?.nis || "";

    document.getElementById("siswa-kelas").innerHTML = `
            <option value="">Pilih kelas siswa</option>
            ${getKelasOptions(siswa?.class_id || "")}
        `;

    document.getElementById("siswa-kelompok").value = siswa?.kelompok || "";

    const sExtras = document.getElementById("siswa-edit-extras");
    const sFotoCur = document.getElementById("siswa-foto-current");
    const sFotoLink = document.getElementById("siswa-foto-link");
    const sClearFoto = document.getElementById("siswa-clear-foto");
    if (sClearFoto) sClearFoto.checked = false;
    if (mode === "ubah" && siswa) {
      sExtras.classList.remove("hidden");
      document.getElementById("siswa-email").value = siswa.email || "";
      if (siswa.foto_profil) {
        sFotoLink.href = apiUrl(siswa.foto_profil);
        sFotoCur.classList.remove("hidden");
      } else {
        sFotoCur.classList.add("hidden");
      }
    } else {
      sExtras.classList.add("hidden");
      sFotoCur.classList.add("hidden");
    }

    document.getElementById("siswa-form-title").textContent =
      mode === "tambah" ? "Tambah Siswa" : "Ubah Data Siswa";

    document.getElementById("siswa-form-info").textContent =
      mode === "tambah"
        ? "Username dibuat otomatis dan password awal menggunakan NIS."
        : "Username dan password tidak berubah saat data diperbarui.";

    document.getElementById("btn-simpan-siswa").textContent =
      mode === "tambah" ? "Simpan" : "Simpan Perubahan";

    wrapper.classList.remove("hidden");

    wrapper.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }

  function closeForm() {
    document.getElementById("siswa-form-wrapper").classList.add("hidden");

    document.getElementById("form-siswa").reset();
    document.getElementById("siswa-kelompok").value = "";
  }

  // EVENT: Tambah siswa
  container.addEventListener("click", async (event) => {
    const button = event.target.closest("button");

    if (!button) return;

    if (button.id === "btn-tambah-siswa") {
      openForm("tambah");
      return;
    }

    if (button.id === "btn-tutup-form" || button.id === "btn-batal-siswa") {
      closeForm();
      return;
    }

    const action = button.dataset.action;
    const id = Number(button.dataset.id);

    if (!action || !id) return;

    const siswa = siswaList.find((item) => Number(item.id) === id);

    if (!siswa) return;

    if (action === "edit") {
      openForm("ubah", siswa);
      return;
    }

    if (action === "delete") {
      const yakin = confirm(
        `Yakin ingin menghapus akun siswa ${siswa.nama}?\n\n` +
          "Penghapusan akan ditolak apabila siswa sudah memiliki riwayat pengumpulan tugas.",
      );

      if (!yakin) return;

      try {
        const result = await request(`${API}/${id}`, {
          method: "DELETE",
        });

        showMessage(result.message, "success");
        await loadSiswa();
      } catch (error) {
        showMessage(error.message);
      }
    }
  });

  // EVENT: Pilih kelas, kelompok otomatis terisi
  container.addEventListener("change", (event) => {
    if (event.target.id !== "siswa-kelas") return;

    const selected = kelasList.find(
      (kelas) => String(kelas.id) === String(event.target.value),
    );

    document.getElementById("siswa-kelompok").value = selected?.kelompok || "";
  });

  // EVENT: Pencarian
  container.addEventListener("input", (event) => {
    if (event.target.id === "cari-siswa") {
      renderTable(event.target.value);
    }
  });

  // EVENT: Simpan data
  container.addEventListener("submit", async (event) => {
    if (event.target.id !== "form-siswa") return;

    event.preventDefault();

    const id = document.getElementById("siswa-id").value;
    const nama = document.getElementById("siswa-nama").value.trim();
    const nis = document.getElementById("siswa-nis").value.trim();
    const class_id = Number(document.getElementById("siswa-kelas").value);

    if (!nama || !nis || !class_id) {
      showMessage("Nama, NIS, dan kelas wajib diisi.");
      return;
    }

    const submitButton = document.getElementById("btn-simpan-siswa");

    submitButton.disabled = true;
    submitButton.textContent = "Menyimpan...";

    try {
      let reqBody;
      if (modeForm === "tambah") {
        reqBody = JSON.stringify({
          nama,
          nis,
          class_id,
        });
      } else {
        reqBody = new FormData();
        reqBody.append("nama", nama);
        reqBody.append("nis", nis);
        reqBody.append("class_id", String(class_id));
        reqBody.append(
          "email",
          document.getElementById("siswa-email")?.value.trim() || "",
        );
        const sFotoFile = document.getElementById("siswa-foto")?.files[0];
        const sNewPass = document.getElementById("siswa-password")?.value || "";
        const sClearFoto = document.getElementById("siswa-clear-foto")?.checked;
        if (sFotoFile) reqBody.append("foto_profil", sFotoFile);
        else if (sClearFoto) reqBody.append("clear_foto", "true");
        if (sNewPass) reqBody.append("password", sNewPass);
      }

      const result = await request(
        modeForm === "tambah" ? API : `${API}/${id}`,
        {
          method: modeForm === "tambah" ? "POST" : "PUT",
          body: reqBody,
        },
      );

      closeForm();

      if (modeForm === "tambah" && result.data) {
        const data = result.data;

        alert(
          "Akun siswa berhasil dibuat!\n\n" +
            `Nama: ${data.nama}\n` +
            `NIS: ${data.nis}\n` +
            `Username: ${data.username}\n` +
            `Password awal: ${data.password_awal}\n` +
            `Kelas: ${data.kelas}\n` +
            `Kelompok: ${data.kelompok}\n\n` +
            "Simpan informasi login ini untuk diberikan kepada siswa.",
        );
      } else {
        showMessage(result.message, "success");
      }

      await loadSiswa();
    } catch (error) {
      showMessage(error.message);
    } finally {
      submitButton.disabled = false;
      submitButton.textContent =
        modeForm === "tambah" ? "Simpan" : "Simpan Perubahan";
    }
  });

  // INISIALISASI
  try {
    await loadKelas();
    renderPage();
    await loadSiswa();
  } catch (error) {
    console.error(error);

    container.innerHTML = `
            <div class="bg-red-50 border border-red-200
                        text-red-700 rounded-lg p-4">
                Gagal memuat halaman Data Siswa:
                ${escapeHTML(error.message)}
            </div>
        `;
  }
}

/* 
   API MANAJEMEN DATA KELAS
 */

async function initKelasPage() {
  const API = apiUrl("/api/admin/kelas");
  const GURU_API = `${API}/guru`;

  const container = document.getElementById("crud");
  const token = sessionStorage.getItem("token");

  if (!container) return;

  if (!token) {
    location.href = "../index.html";
    return;
  }

  if (container.dataset.kelasInitialized === "true") return;
  container.dataset.kelasInitialized = "true";

  let kelasList = [];
  let guruList = [];

  function escapeHTML(value) {
    return String(value ?? "").replace(
      /[&<>"']/g,
      (char) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#039;",
        })[char],
    );
  }

  async function request(url, options = {}) {
    const response = await fetch(url, {
      ...options,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...options.headers,
      },
    });

    const result = await response.json().catch(() => ({}));

    if (response.status === 401 || response.status === 403) {
      sessionStorage.clear();
      location.href = "../index.html";
      throw new Error("Sesi login berakhir. Silakan login kembali.");
    }

    if (!response.ok || result.success === false) {
      throw new Error(result.message || "Terjadi kesalahan.");
    }

    return result;
  }

  function showMessage(message, type = "error") {
    const box = document.getElementById("kelas-message");

    if (!box) return;

    const style =
      type === "success"
        ? "bg-green-100 text-green-700 border-green-300"
        : "bg-red-100 text-red-700 border-red-300";

    box.innerHTML = `
            <div class="border rounded-lg p-3 ${style}">
                ${escapeHTML(message)}
            </div>
        `;
  }

  function guruOptions(selected = "") {
    return guruList
      .map(
        (guru) => `
            <option value="${guru.id}"
                ${String(guru.id) === String(selected) ? "selected" : ""}>
                ${escapeHTML(guru.nama)} - ${escapeHTML(guru.mapel || "-")}
            </option>
        `,
      )
      .join("");
  }

  function renderPage() {
    container.innerHTML = `
            <div class="space-y-6">

                <div class="flex flex-col sm:flex-row
                            sm:items-center sm:justify-between gap-4">
                    <div>
                        <h1 class="text-2xl font-bold text-gray-800">
                            Data Kelas
                        </h1>
                        <p class="text-sm text-gray-500 mt-1">
                            Kelola kelas, kelompok penelitian, dan Guru Wali.
                        </p>
                    </div>

                    <button id="btn-tambah-kelas"
                        class="bg-blue-600 hover:bg-blue-700 text-white
                               px-4 py-2 rounded-lg text-sm font-medium">
                        + Tambah Kelas
                    </button>
                </div>

                <div id="kelas-message"></div>

                <div id="kelas-form-wrapper" class="hidden">
                    <div class="bg-white border border-gray-200
                                rounded-xl shadow-sm p-5">

                        <h2 id="kelas-form-title"
                            class="text-lg font-semibold text-gray-800 mb-5">
                            Tambah Kelas
                        </h2>

                        <form id="form-kelas"
                            class="grid grid-cols-1 md:grid-cols-2 gap-4">

                            <input type="hidden" id="kelas-id">

                            <div>
                                <label class="block text-sm font-medium
                                              text-gray-700 mb-1">
                                    Nama Kelas
                                </label>
                                <input type="text" id="kelas-nama"
                                    required maxlength="100"
                                    placeholder="Contoh: X TKJ 1"
                                    class="w-full border border-blue-300
                                           rounded-lg px-3 py-2 text-sm
                                           focus:outline-none focus:border-blue-600
                                           focus:ring-2 focus:ring-blue-100">
                            </div>

                            <div>
                                <label class="block text-sm font-medium
                                              text-gray-700 mb-1">
                                    Kelompok Penelitian
                                </label>
                                <select id="kelas-kelompok" required
                                    class="w-full border border-blue-300
                                           rounded-lg px-3 py-2 text-sm bg-white
                                           focus:outline-none focus:border-blue-600
                                           focus:ring-2 focus:ring-blue-100">
                                    <option value="">Pilih kelompok</option>
                                    <option value="Eksperimen">Eksperimen</option>
                                    <option value="Kontrol">Kontrol</option>
                                </select>
                            </div>

                            <div>
                                <label class="block text-sm font-medium
                                              text-gray-700 mb-1">
                                    Guru Wali
                                </label>
                                <select id="kelas-guru"
                                    class="w-full border border-blue-300
                                           rounded-lg px-3 py-2 text-sm bg-white
                                           focus:outline-none focus:border-blue-600
                                           focus:ring-2 focus:ring-blue-100">
                                    <option value="">Belum ditentukan</option>
                                    ${guruOptions()}
                                </select>
                            </div>

                            

                            <div>
                                <label class="block text-sm font-medium
                                              text-gray-700 mb-1">
                                    Kapasitas Siswa
                                </label>
                                <input type="number" id="kelas-kapasitas"
                                    required min="1" step="1" value="30"
                                    class="w-full border border-blue-300
                                           rounded-lg px-3 py-2 text-sm
                                           focus:outline-none focus:border-blue-600
                                           focus:ring-2 focus:ring-blue-100">
                            </div>

                            <div class="md:col-span-2 flex gap-2 pt-2">
                                <button type="submit" id="btn-simpan-kelas"
                                    class="bg-blue-600 hover:bg-blue-700
                                           text-white px-5 py-2 rounded-lg
                                           text-sm font-medium">
                                    Simpan
                                </button>

                                <button type="button" id="btn-batal-kelas"
                                    class="bg-red-600 hover:bg-red-700
                                           text-white px-5 py-2 rounded-lg
                                           text-sm font-medium">
                                    Batal
                                </button>
                            </div>
                        </form>
                    </div>
                </div>

                <div class="bg-white border border-gray-200
                            rounded-xl shadow-sm overflow-hidden">

                    <div class="p-5 border-b border-gray-100
                                flex justify-between items-center">
                        <div>
                            <h2 class="font-semibold text-gray-800">
                                Daftar Kelas
                            </h2>
                            <p class="text-sm text-gray-500 mt-1">
                                Total kelas:
                                <span id="total-kelas"
                                    class="font-semibold text-blue-600">0</span>
                            </p>
                        </div>

                        <button id="btn-refresh-kelas"
                            class="px-3 py-2 border rounded-lg text-sm
                                   hover:bg-gray-50">
                            Refresh
                        </button>
                    </div>

                    <div class="overflow-x-auto">
                        <table class="w-full text-sm text-left">
                            <thead class="bg-gray-50 text-gray-600">
                                <tr>
                                    <th class="p-3">No</th>
                                    <th class="p-3">Nama Kelas</th>
                                    <th class="p-3">Kelompok</th>
                                    <th class="p-3">Guru Wali</th>
                                    <th class="p-3">Jumlah Siswa</th>
                                    <th class="p-3">Kapasitas</th>
                                    <th class="p-3 text-right">Aksi</th>
                                </tr>
                            </thead>

                            <tbody id="kelas-table-body">
                                <tr>
                                    <td colspan="8"
                                        class="p-6 text-center text-gray-400">
                                        Memuat data kelas...
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        `;

    renderTable();
  }

  function renderTable() {
    const tbody = document.getElementById("kelas-table-body");
    const total = document.getElementById("total-kelas");

    total.textContent = kelasList.length;

    if (!kelasList.length) {
      tbody.innerHTML = `
                <tr>
                    <td colspan="8"
                        class="p-6 text-center text-gray-400">
                        Belum ada data kelas.
                    </td>
                </tr>
            `;
      return;
    }

    tbody.innerHTML = kelasList
      .map((kelas, index) => {
        const kelompokStyle =
          kelas.kelompok === "Eksperimen"
            ? "bg-blue-100 text-blue-700"
            : "bg-orange-100 text-orange-700";

        return `
                <tr class="border-t border-gray-100 hover:bg-blue-50/40">
                    <td class="p-3 text-gray-500">${index + 1}</td>

                    <td class="p-3 font-medium text-gray-800">
                        ${escapeHTML(kelas.nama)}
                    </td>

                    <td class="p-3">
                        <span class="px-2 py-1 rounded-md text-xs font-medium
                                     ${kelompokStyle}">
                            ${escapeHTML(kelas.kelompok)}
                        </span>
                    </td>

                    <td class="p-3">
                        ${escapeHTML(kelas.nama_guru || "Belum ditentukan")}
                    </td>

                    <td class="p-3">
                        ${escapeHTML(kelas.mapel)}
                    </td>

                    <td class="p-3">
                        ${Number(kelas.jumlah_siswa || 0)} siswa
                    </td>

                    <td class="p-3">
                        ${Number(kelas.kapasitas)} siswa
                    </td>

                    <td class="p-3 text-right whitespace-nowrap">
                        <button type="button"
                            data-action="edit"
                            data-id="${kelas.id}"
                            class="text-blue-600 hover:text-blue-800
                                   font-medium mr-3">
                            Ubah
                        </button>

                        <button type="button"
                            data-action="delete"
                            data-id="${kelas.id}"
                            class="text-red-600 hover:text-red-800 font-medium">
                            Hapus
                        </button>
                    </td>
                </tr>
            `;
      })
      .join("");
  }

  async function loadData() {
    const [kelasResult, guruResult] = await Promise.all([
      request(API),
      request(GURU_API),
    ]);

    kelasList = kelasResult.data || [];
    guruList = guruResult.data || [];
  }

  function openForm(kelas = null) {
    const form = document.getElementById("form-kelas");

    form.reset();

    document.getElementById("kelas-id").value = kelas?.id || "";
    document.getElementById("kelas-nama").value = kelas?.nama || "";
    document.getElementById("kelas-kelompok").value = kelas?.kelompok || "";
    const mapelEl = document.getElementById("kelas-mapel");
    if (mapelEl) mapelEl.value = kelas?.mapel || "";
    document.getElementById("kelas-kapasitas").value = kelas?.kapasitas || 30;

    document.getElementById("kelas-guru").innerHTML = `
            <option value="">Belum ditentukan</option>
            ${guruOptions(kelas?.guru_id || "")}
        `;

    document.getElementById("kelas-form-title").textContent = kelas
      ? "Ubah Data Kelas"
      : "Tambah Kelas";

    document.getElementById("btn-simpan-kelas").textContent = kelas
      ? "Simpan Perubahan"
      : "Simpan";

    document.getElementById("kelas-form-wrapper").classList.remove("hidden");

    document
      .getElementById("kelas-form-wrapper")
      .scrollIntoView({ behavior: "smooth" });
  }

  function closeForm() {
    document.getElementById("kelas-form-wrapper").classList.add("hidden");

    document.getElementById("form-kelas").reset();
  }

  container.addEventListener("click", async (event) => {
    const button = event.target.closest("button");
    if (!button) return;

    if (button.id === "btn-tambah-kelas") {
      openForm();
      return;
    }

    if (button.id === "btn-batal-kelas") {
      closeForm();
      return;
    }

    if (button.id === "btn-refresh-kelas") {
      try {
        await loadData();
        renderTable();
        showMessage("Data kelas berhasil diperbarui.", "success");
      } catch (error) {
        showMessage(error.message);
      }
      return;
    }

    const action = button.dataset.action;
    const id = Number(button.dataset.id);

    if (!action || !id) return;

    const kelas = kelasList.find((item) => Number(item.id) === id);
    if (!kelas) return;

    if (action === "edit") {
      openForm(kelas);
      return;
    }

    if (action === "delete") {
      const yakin = confirm(
        `Yakin ingin menghapus kelas ${kelas.nama}?\n\n` +
          "Siswa yang terdaftar akan kehilangan hubungan dengan kelas ini.",
      );

      if (!yakin) return;

      try {
        const result = await request(`${API}/${id}`, {
          method: "DELETE",
        });

        showMessage(result.message, "success");
        await loadData();
        renderTable();
      } catch (error) {
        showMessage(error.message);
      }
    }
  });

  container.addEventListener("submit", async (event) => {
    if (event.target.id !== "form-kelas") return;

    event.preventDefault();

    const id = document.getElementById("kelas-id").value;

    const payload = {
      nama: document.getElementById("kelas-nama").value.trim(),
      kelompok: document.getElementById("kelas-kelompok").value,
      guru_id: document.getElementById("kelas-guru").value || null,
      mapel: document.getElementById("kelas-mapel")?.value?.trim() || "Umum",
      kapasitas: Number(document.getElementById("kelas-kapasitas").value),
    };

    if (
      !payload.nama ||
      !payload.kelompok ||
      !payload.mapel ||
      !Number.isInteger(payload.kapasitas) ||
      payload.kapasitas < 1
    ) {
      showMessage("Lengkapi seluruh data kelas dengan benar.");
      return;
    }

    const button = document.getElementById("btn-simpan-kelas");
    button.disabled = true;
    button.textContent = "Menyimpan...";

    try {
      const result = await request(id ? `${API}/${id}` : API, {
        method: id ? "PUT" : "POST",
        body: JSON.stringify(payload),
      });

      closeForm();

      showMessage(result.message, "success");

      await loadData();
      renderTable();
    } catch (error) {
      showMessage(error.message);
    } finally {
      button.disabled = false;
      button.textContent = id ? "Simpan Perubahan" : "Simpan";
    }
  });

  try {
    await loadData();
    renderPage();
  } catch (error) {
    console.error(error);

    container.innerHTML = `
            <div class="bg-red-50 border border-red-200
                        text-red-700 rounded-lg p-4">
                Gagal memuat Data Kelas:
                ${escapeHTML(error.message)}
            </div>
        `;
  }
}

//
// 1. INTEGRASI HALAMAN MATERI GURU
//
async function initMateriGuruPage() {
  const container = document.getElementById("crud");
  if (!container) return;

  const API = apiUrl("/api/materials");
  const token = sessionStorage.getItem("token");

  if (!token) {
    window.location.href = "../index.html";
    return;
  }

  let materialsData = [];
  let classesData = [];

  function escapeHTML(str) {
    return String(str ?? "").replace(
      /[&<>"']/g,
      (char) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#039;",
        })[char],
    );
  }

  async function request(url, options = {}) {
    const isFormData = options.body instanceof FormData;
    const headers = {
      Authorization: `Bearer ${token}`,
      ...(options.headers || {}),
    };
    if (!isFormData && !headers["Content-Type"]) {
      headers["Content-Type"] = "application/json";
    }

    const res = await fetch(url, {
      ...options,
      headers,
    });

    if (res.status === 401 || res.status === 403) {
      alert("Sesi login berakhir atau akses ditolak.");
      sessionStorage.clear();
      window.location.href = "../index.html";
      throw new Error("Akses ditolak.");
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.message || "Terjadi kesalahan pada server.");
    }
    return data;
  }

  function showMessage(msg, type = "error") {
    const el = document.getElementById("materi-message");
    if (!el) return;
    el.className =
      type === "success"
        ? "mb-4 p-4 rounded-xl bg-green-50 text-green-700 border border-green-200 text-sm"
        : "mb-4 p-4 rounded-xl bg-red-50 text-red-700 border border-red-200 text-sm";
    el.textContent = msg;
    el.classList.remove("hidden");
    setTimeout(() => el.classList.add("hidden"), 5000);
  }

  async function loadData() {
    try {
      const [matRes, clsRes] = await Promise.all([
        request(API),
        request(`${API}/kelas-options`),
      ]);
      materialsData = matRes.data || [];
      classesData = clsRes.data || [];
    } catch (err) {
      console.error("Load data materi guru gagal:", err);
      throw err;
    }
  }

  function renderPage() {
    container.innerHTML = `
      <div class="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
        <div>
          <h1 class="text-3xl font-bold text-gray-800">Kelola Materi Pembelajaran</h1>
          <p class="text-gray-500 mt-1">Tambah, ubah, atau hapus materi pembelajaran mikrokontroler Arduino Uno milik Anda.</p>
        </div>
        <div class="flex gap-2">
          <button id="btn-tambah-materi" class="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 py-2 rounded-xl text-sm shadow transition">
            + Tambah Materi
          </button>
          <button id="btn-refresh-materi" class="inline-flex items-center gap-1.5 border border-gray-300 hover:bg-gray-50 text-gray-700 px-4 py-2 rounded-xl text-sm transition">
            ${lucideIcon("refresh-cw", "w-4 h-4")} Refresh
          </button>
        </div>
      </div>

      <div id="materi-message" class="hidden"></div>

      <!-- FORM TAMBAH / UBAH MATERI -->
      <div id="materiFormArea" class="hidden bg-white rounded-2xl shadow-lg border border-blue-100 p-6 mb-8 max-w-4xl transition">
        <h2 id="materiFormTitle" class="text-xl font-bold text-gray-800 mb-4 pb-2 border-b">Tambah Materi Baru</h2>
        <form id="materiForm" class="space-y-4 text-sm">
          <input type="hidden" id="materi-id">

          <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div class="md:col-span-2">
              <label class="block text-xs font-bold text-gray-600 mb-1">Judul Materi <span class="text-red-500">*</span></label>
              <input type="text" id="materi-judul" required placeholder="Contoh: Input dan Output Digital" class="field">
            </div>
            <div>
              <label class="block text-xs font-bold text-gray-600 mb-1">Pertemuan Ke- <span class="text-red-500">*</span></label>
              <input type="number" id="materi-pertemuan" required min="1" max="255" placeholder="1" class="field">
            </div>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label class="block text-xs font-bold text-gray-600 mb-1">Tahap PjBL <span class="text-red-500">*</span></label>
              <select id="materi-tahap" required class="field bg-white">
                <option value="Orientasi masalah">1. Orientasi masalah</option>
                <option value="Perencanaan proyek">2. Perencanaan proyek</option>
                <option value="Pelaksanaan proyek">3. Pelaksanaan proyek</option>
                <option value="Monitoring proyek">4. Monitoring proyek</option>
                <option value="Presentasi dan evaluasi">5. Presentasi dan evaluasi</option>
              </select>
            </div>
            <div>
              <label class="block text-xs font-bold text-gray-600 mb-1">Level Kognitif <span class="text-red-500">*</span></label>
              <select id="materi-level" required class="field bg-white">
                <option value="C1-C2">C1-C2 (Mengingat, Memahami)</option>
                <option value="C2-C3">C2-C3 (Memahami, Menerapkan)</option>
                <option value="C3-C4">C3-C4 (Menerapkan, Menganalisis)</option>
                <option value="C4-C6">C4-C6 (Analisis, Evaluasi, Kreasi)</option>
              </select>
            </div>
            <div>
              <label class="block text-xs font-bold text-gray-600 mb-1">Target Kelas</label>
              <select id="materi-kelas" class="field bg-white">
                <option value="">Semua Kelas</option>
                ${classesData.map((c) => `<option value="${c.id}">${escapeHTML(c.nama)} (${escapeHTML(c.kelompok)})</option>`).join("")}
              </select>
            </div>
          </div>

          <div>
            <label class="block text-xs font-bold text-gray-600 mb-1">Tujuan Pembelajaran / Ringkasan Deskripsi</label>
            <textarea id="materi-deskripsi" rows="2" placeholder="Tuliskan tujuan pembelajaran atau ringkasan topik pertemuan ini..." class="field"></textarea>
          </div>

          <div>
            <label class="block text-xs font-bold text-gray-600 mb-1">Uraian Materi / Konten Pembelajaran</label>
            <textarea id="materi-konten" rows="6" placeholder="Tuliskan uraian materi, penjelasan fungsi Arduino, sintaks kode, dan petunjuk praktikum..." class="field font-mono text-xs"></textarea>
          </div>

          <div class="bg-gray-50 border border-gray-200 rounded-xl p-4 space-y-3">
            <div class="flex items-center justify-between">
              <h3 class="text-xs font-bold text-gray-700 uppercase tracking-wider">Media Pembelajaran (Opsional)</h3>
              <span class="text-[11px] text-gray-400">Tidak wajib diisi — dapat dikosongkan</span>
            </div>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-bold text-gray-600 mb-1">Link Video YouTube / URL Video (Opsional)</label>
                <input type="url" id="materi-video-url" placeholder="https://www.youtube.com/watch?v=..." class="field bg-white">
              </div>
              <div>
                <label class="block text-xs font-bold text-gray-600 mb-1">Upload File Video (Opsional, MP4/WebM)</label>
                <input type="file" id="materi-video-file" accept="video/*" class="field bg-white text-xs">
              </div>
            </div>
            <div>
              <label class="block text-xs font-bold text-gray-600 mb-1">Upload File PDF Materi (Opsional)</label>
              <input type="file" id="materi-pdf-file" accept="application/pdf,.pdf" class="field bg-white text-xs">
              <div id="materi-pdf-current" class="hidden mt-1.5 flex items-center justify-between text-xs text-blue-700 bg-blue-50 px-3 py-1.5 rounded-lg">
                <a id="materi-pdf-link" href="#" target="_blank" rel="noopener noreferrer" class="underline font-medium">Lihat PDF saat ini</a>
                <label class="flex items-center gap-1 text-red-600 cursor-pointer">
                  <input type="checkbox" id="materi-clear-pdf"> Hapus PDF
                </label>
              </div>
            </div>
          </div>

          <div class="flex gap-2 pt-2">
            <button type="submit" id="btn-simpan-materi" class="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-6 py-2 rounded-xl transition">
              Simpan Materi
            </button>
            <button type="button" id="btn-batal-materi" class="border border-gray-300 hover:bg-gray-100 text-gray-700 px-6 py-2 rounded-xl transition">
              Batal
            </button>
          </div>
        </form>
      </div>

      <!-- TABEL DATA MATERI -->
      <div class="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead class="bg-gray-50 text-left text-gray-600 border-b">
              <tr>
                <th class="p-4 w-16 text-center">Pert.</th>
                <th class="p-4">Judul Materi</th>
                <th class="p-4">Tahap PjBL</th>
                <th class="p-4">Level</th>
                <th class="p-4">Kelas</th>
                <th class="p-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody id="materiTableBody" class="divide-y divide-gray-100"></tbody>
          </table>
        </div>
      </div>

      <!-- MODAL PRATINJAU MATERI -->
      <div id="previewModal" class="hidden fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
        <div class="bg-white rounded-2xl max-w-2xl w-full max-h-[85vh] overflow-y-auto p-6 shadow-2xl">
          <div class="flex justify-between items-start pb-3 border-b">
            <div>
              <span id="previewTag" class="text-xs font-bold px-2.5 py-1 rounded-full bg-blue-100 text-blue-700"></span>
              <h2 id="previewJudul" class="text-xl font-bold text-gray-800 mt-2"></h2>
            </div>
            <button id="btnClosePreview" class="text-gray-400 hover:text-gray-600 text-2xl font-bold leading-none">&times;</button>
          </div>
          <div class="mt-4 space-y-4">
            <div>
              <h4 class="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Tujuan Pembelajaran</h4>
              <p id="previewDeskripsi" class="text-gray-700 bg-gray-50 p-3 rounded-lg text-sm"></p>
            </div>
            <div>
              <h4 class="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Uraian Materi</h4>
              <div id="previewKonten" class="text-gray-700 whitespace-pre-wrap bg-gray-50 p-4 rounded-lg text-sm font-sans leading-relaxed"></div>
            </div>
            <div id="previewMedia" class="hidden space-y-2 pt-2 border-t">
              <h4 class="text-xs font-bold text-gray-500 uppercase tracking-wider">Media Pembelajaran</h4>
              <div id="previewMediaLinks" class="flex flex-wrap gap-2"></div>
            </div>
          </div>
          <div class="mt-6 flex justify-end">
            <button id="btnDonePreview" class="px-5 py-2 bg-gray-200 hover:bg-gray-300 text-gray-800 rounded-lg text-sm font-semibold transition">Tutup</button>
          </div>
        </div>
      </div>
    `;

    renderTable();
    initEvents();
  }

  function renderTable() {
    const tbody = document.getElementById("materiTableBody");
    if (!tbody) return;

    if (!materialsData.length) {
      tbody.innerHTML = `
        <tr>
          <td colspan="6" class="p-8 text-center text-gray-400">
            Belum ada materi pembelajaran yang dibuat. Klik <b>+ Tambah Materi</b> untuk memulai.
          </td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = materialsData
      .map(
        (m) => `
      <tr class="hover:bg-gray-50 transition">
        <td class="p-4 text-center font-bold text-blue-600">
          <span class="w-8 h-8 rounded-full bg-blue-50 flex items-center justify-center mx-auto">${m.pertemuan}</span>
        </td>
        <td class="p-4">
          <div class="font-semibold text-gray-800">${escapeHTML(m.judul)}</div>
          <div class="text-xs text-gray-400 line-clamp-1">${escapeHTML(m.deskripsi || "Tidak ada deskripsi singkat")}</div>
          <div class="flex gap-1.5 mt-1">
            ${m.video_url ? `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-red-50 text-red-600 border border-red-100">${lucideIcon("play", "w-3 h-3")} Video</span>` : ""}
            ${m.pdf_url ? `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-100">${lucideIcon("file-text", "w-3 h-3")} PDF</span>` : ""}
          </div>
        </td>
        <td class="p-4">
          <span class="inline-block px-2.5 py-1 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700 border border-indigo-100">
            ${escapeHTML(m.tahap_pjbl)}
          </span>
        </td>
        <td class="p-4">
          <span class="inline-block px-2 py-0.5 rounded text-xs font-semibold bg-gray-100 text-gray-700">
            ${escapeHTML(m.level_kognitif)}
          </span>
        </td>
        <td class="p-4 text-xs text-gray-600">
          ${escapeHTML(m.nama_kelas ? `${m.nama_kelas} (${m.kelompok_kelas || "-"})` : "Semua Kelas")}
        </td>
        <td class="p-4 text-right whitespace-nowrap">
          <button type="button" data-preview="${m.id}" class="text-gray-600 hover:text-gray-900 mr-3 text-xs font-semibold underline">
            Lihat
          </button>
          <button type="button" data-edit="${m.id}" class="text-blue-600 hover:text-blue-800 mr-3 text-xs font-semibold">
            Ubah
          </button>
          <button type="button" data-delete="${m.id}" class="text-red-600 hover:text-red-800 text-xs font-semibold">
            Hapus
          </button>
        </td>
      </tr>
    `,
      )
      .join("");
  }

  function openForm(material = null) {
    const area = document.getElementById("materiFormArea");
    const form = document.getElementById("materiForm");
    form.reset();

    document.getElementById("materi-id").value = material?.id || "";
    document.getElementById("materi-judul").value = material?.judul || "";
    document.getElementById("materi-pertemuan").value =
      material?.pertemuan || "";
    document.getElementById("materi-tahap").value =
      material?.tahap_pjbl || "Orientasi masalah";
    document.getElementById("materi-level").value =
      material?.level_kognitif || "C1-C2";
    document.getElementById("materi-kelas").value = material?.class_id || "";
    document.getElementById("materi-deskripsi").value =
      material?.deskripsi || "";
    document.getElementById("materi-konten").value = material?.konten || "";
    document.getElementById("materi-video-url").value =
      material?.video_url && /^https?:\/\//i.test(material.video_url)
        ? material.video_url
        : "";
    document.getElementById("materi-video-file").value = "";
    document.getElementById("materi-pdf-file").value = "";

    const pdfCurrent = document.getElementById("materi-pdf-current");
    const pdfLink = document.getElementById("materi-pdf-link");
    const clearPdf = document.getElementById("materi-clear-pdf");
    if (clearPdf) clearPdf.checked = false;
    if (material?.pdf_url) {
      pdfLink.href = apiUrl(material.pdf_url);
      pdfCurrent.classList.remove("hidden");
    } else {
      pdfCurrent.classList.add("hidden");
    }

    document.getElementById("materiFormTitle").textContent = material
      ? "Ubah Materi Pembelajaran"
      : "Tambah Materi Baru";

    document.getElementById("btn-simpan-materi").textContent = material
      ? "Simpan Perubahan"
      : "Simpan Materi";

    area.classList.remove("hidden");
    area.scrollIntoView({ behavior: "smooth" });
  }

  function closeForm() {
    const area = document.getElementById("materiFormArea");
    if (area) area.classList.add("hidden");
  }

  function openPreview(id) {
    const m = materialsData.find((item) => item.id == id);
    if (!m) return;

    document.getElementById("previewTag").textContent =
      `Pertemuan ${m.pertemuan} · ${m.tahap_pjbl} · ${m.level_kognitif}`;
    document.getElementById("previewJudul").textContent = m.judul;
    document.getElementById("previewDeskripsi").textContent =
      m.deskripsi || "Tidak ada deskripsi tujuan pembelajaran.";
    document.getElementById("previewKonten").textContent =
      m.konten || "Belum ada uraian konten pembelajaran.";

    const mediaBox = document.getElementById("previewMedia");
    const mediaLinks = document.getElementById("previewMediaLinks");
    const links = [];
    if (m.video_url) {
      const vUrl = apiUrl(m.video_url);
      links.push(
        `<a href="${escapeHTML(vUrl)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-50 text-red-700 hover:bg-red-100 text-xs font-semibold">▶ Buka Video Pembelajaran ↗</a>`,
      );
    }
    if (m.pdf_url) {
      const pUrl = apiUrl(m.pdf_url);
      links.push(
        `<a href="${escapeHTML(pUrl)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 text-amber-800 hover:bg-amber-100 text-xs font-semibold">📄 Buka / Unduh PDF ↗</a>`,
      );
    }
    if (links.length) {
      mediaLinks.innerHTML = links.join("");
      mediaBox.classList.remove("hidden");
    } else {
      mediaBox.classList.add("hidden");
    }

    document.getElementById("previewModal").classList.remove("hidden");
  }

  function closePreview() {
    const modal = document.getElementById("previewModal");
    if (modal) modal.classList.add("hidden");
  }

  function initEvents() {
    document.getElementById("btn-tambah-materi").onclick = () => openForm();
    document.getElementById("btn-batal-materi").onclick = () => closeForm();
    document.getElementById("btn-refresh-materi").onclick = async () => {
      try {
        await loadData();
        renderTable();
        showMessage("Data materi berhasil diperbarui.", "success");
      } catch (e) {
        showMessage(e.message);
      }
    };

    document.getElementById("btnClosePreview").onclick = closePreview;
    document.getElementById("btnDonePreview").onclick = closePreview;

    const tbody = document.getElementById("materiTableBody");
    tbody.onclick = async (e) => {
      const btnPreview = e.target.closest("[data-preview]");
      if (btnPreview) {
        openPreview(btnPreview.dataset.preview);
        return;
      }

      const btnEdit = e.target.closest("[data-edit]");
      if (btnEdit) {
        const item = materialsData.find((m) => m.id == btnEdit.dataset.edit);
        if (item) openForm(item);
        return;
      }

      const btnDelete = e.target.closest("[data-delete]");
      if (btnDelete) {
        const id = btnDelete.dataset.delete;
        const item = materialsData.find((m) => m.id == id);
        if (
          !confirm(`Hapus materi "${item ? item.judul : id}" secara permanen?`)
        )
          return;

        try {
          const res = await request(`${API}/${id}`, { method: "DELETE" });
          showMessage(res.message, "success");
          await loadData();
          renderTable();
        } catch (err) {
          showMessage(err.message);
        }
      }
    };

    document.getElementById("materiForm").onsubmit = async (e) => {
      e.preventDefault();
      const id = document.getElementById("materi-id").value;
      const formData = new FormData();
      formData.append(
        "judul",
        document.getElementById("materi-judul").value.trim(),
      );
      formData.append(
        "pertemuan",
        document.getElementById("materi-pertemuan").value,
      );
      formData.append(
        "tahap_pjbl",
        document.getElementById("materi-tahap").value,
      );
      formData.append(
        "level_kognitif",
        document.getElementById("materi-level").value,
      );
      const classVal = document.getElementById("materi-kelas").value;
      if (classVal) formData.append("class_id", classVal);
      formData.append(
        "deskripsi",
        document.getElementById("materi-deskripsi").value.trim(),
      );
      formData.append(
        "konten",
        document.getElementById("materi-konten").value.trim(),
      );

      const videoUrlVal = document
        .getElementById("materi-video-url")
        .value.trim();
      const videoFile = document.getElementById("materi-video-file").files[0];
      const pdfFile = document.getElementById("materi-pdf-file").files[0];
      const clearPdf = document.getElementById("materi-clear-pdf")?.checked;

      if (videoFile) {
        formData.append("video_file", videoFile);
      } else if (videoUrlVal || !id) {
        formData.append("video_url", videoUrlVal);
      }
      if (pdfFile) {
        formData.append("pdf_file", pdfFile);
      }
      if (clearPdf) {
        formData.append("clear_pdf", "true");
      }

      const btn = document.getElementById("btn-simpan-materi");
      btn.disabled = true;
      btn.textContent = "Menyimpan...";

      try {
        const res = await request(id ? `${API}/${id}` : API, {
          method: id ? "PUT" : "POST",
          body: formData,
        });

        showMessage(res.message, "success");
        closeForm();
        await loadData();
        renderTable();
      } catch (err) {
        showMessage(err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = id ? "Simpan Perubahan" : "Simpan Materi";
      }
    };
  }

  try {
    await loadData();
    renderPage();
  } catch (error) {
    container.innerHTML = `
      <div class="bg-red-50 border border-red-200 text-red-700 rounded-xl p-6">
        <h3 class="font-bold">Gagal memuat materi pembelajaran</h3>
        <p class="text-sm mt-1">${escapeHTML(error.message)}</p>
      </div>
    `;
  }
}

//
// 2. INTEGRASI HALAMAN MATERI ADMIN (MONITORING)
//
async function initMateriAdminPage() {
  const container = document.getElementById("crud");
  if (!container) return;

  const API = apiUrl("/api/materials");
  const token = sessionStorage.getItem("token");

  if (!token) {
    window.location.href = "../index.html";
    return;
  }

  let allMaterials = [];

  function escapeHTML(str) {
    return String(str ?? "").replace(
      /[&<>"']/g,
      (char) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#039;",
        })[char],
    );
  }

  async function request(url) {
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (res.status === 401 || res.status === 403) {
      alert("Sesi login berakhir atau akses ditolak.");
      sessionStorage.clear();
      window.location.href = "../index.html";
      throw new Error("Akses ditolak.");
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || "Gagal memuat data materi.");
    return data;
  }

  async function loadData() {
    const res = await request(API);
    allMaterials = res.data || [];
  }

  function renderPage() {
    const totalMaterials = allMaterials.length;
    const guruSet = new Set(
      allMaterials.map((m) => m.nama_guru).filter(Boolean),
    );
    const kelasSet = new Set(
      allMaterials.map((m) => m.nama_kelas).filter(Boolean),
    );

    container.innerHTML = `
      <div class="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
        <div>
          <h1 class="text-3xl font-bold text-gray-800">Monitoring Materi Pembelajaran</h1>
          <p class="text-gray-500 mt-1">Pantau seluruh modul mikrokontroler Arduino Uno yang dibuat oleh Guru Wali.</p>
        </div>
        <button id="btn-refresh-admin-materi" class="inline-flex items-center gap-1.5 border border-gray-300 hover:bg-gray-50 text-gray-700 px-4 py-2 rounded-xl text-sm transition">
          ${lucideIcon("refresh-cw", "w-4 h-4")} Refresh
        </button>
      </div>

      <!-- STATISTIK MONITORING -->
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-6 mb-8">
        <div class="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
          <p class="text-xs font-bold text-gray-400 uppercase tracking-wider">Total Materi</p>
          <p class="text-3xl font-bold text-blue-600 mt-1">${totalMaterials}</p>
          <p class="text-xs text-gray-500 mt-1">Materi aktif tersimpan</p>
        </div>
        <div class="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
          <p class="text-xs font-bold text-gray-400 uppercase tracking-wider">Guru Wali</p>
          <p class="text-3xl font-bold text-indigo-600 mt-1">${guruSet.size}</p>
          <p class="text-xs text-gray-500 mt-1">Penyusun modul pembelajaran</p>
        </div>
        <div class="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
          <p class="text-xs font-bold text-gray-400 uppercase tracking-wider">Kelas Terdistribusi</p>
          <p class="text-3xl font-bold text-emerald-600 mt-1">${kelasSet.size || "Semua"}</p>
          <p class="text-xs text-gray-500 mt-1">Kelas penerima materi</p>
        </div>
      </div>

      <!-- PENCARIAN & FILTER -->
      <div class="mb-4">
        <input type="text" id="adminSearchMateri" placeholder="Cari materi berdasarkan judul, guru, atau tahap..."
               class="field max-w-md bg-white">
      </div>

      <!-- TABEL MONITORING -->
      <div class="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead class="bg-gray-50 text-left text-gray-600 border-b">
              <tr>
                <th class="p-4 w-16 text-center">Pert.</th>
                <th class="p-4">Judul Materi</th>
                <th class="p-4">Tahap PjBL</th>
                <th class="p-4">Level</th>
                <th class="p-4">Guru Pembuat</th>
                <th class="p-4">Kelas & Kelompok</th>
                <th class="p-4 text-right">Detail</th>
              </tr>
            </thead>
            <tbody id="adminMateriTableBody" class="divide-y divide-gray-100"></tbody>
          </table>
        </div>
      </div>

      <!-- MODAL DETAIL ADMIN -->
      <div id="adminPreviewModal" class="hidden fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
        <div class="bg-white rounded-2xl max-w-2xl w-full max-h-[85vh] overflow-y-auto p-6 shadow-2xl">
          <div class="flex justify-between items-start pb-3 border-b">
            <div>
              <span id="admTag" class="text-xs font-bold px-2.5 py-1 rounded-full bg-blue-100 text-blue-700"></span>
              <h2 id="admJudul" class="text-xl font-bold text-gray-800 mt-2"></h2>
              <p id="admMeta" class="text-xs text-gray-400 mt-1"></p>
            </div>
            <button id="btnCloseAdminPreview" class="text-gray-400 hover:text-gray-600 text-2xl font-bold leading-none">&times;</button>
          </div>
          <div class="mt-4 space-y-4">
            <div>
              <h4 class="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Tujuan Pembelajaran</h4>
              <p id="admDeskripsi" class="text-gray-700 bg-gray-50 p-3 rounded-lg text-sm"></p>
            </div>
            <div>
              <h4 class="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Konten Materi</h4>
              <div id="admKonten" class="text-gray-700 whitespace-pre-wrap bg-gray-50 p-4 rounded-lg text-sm font-sans leading-relaxed"></div>
            </div>
            <div id="admMedia" class="hidden space-y-2 pt-2 border-t">
              <h4 class="text-xs font-bold text-gray-500 uppercase tracking-wider">Media Pembelajaran</h4>
              <div id="admMediaLinks" class="flex flex-wrap gap-2"></div>
            </div>
          </div>
          <div class="mt-6 flex justify-end">
            <button id="btnDoneAdminPreview" class="px-5 py-2 bg-gray-200 hover:bg-gray-300 text-gray-800 rounded-lg text-sm font-semibold transition">Tutup</button>
          </div>
        </div>
      </div>
    `;

    renderTable(allMaterials);

    document.getElementById("btn-refresh-admin-materi").onclick = async () => {
      await loadData();
      renderPage();
    };

    document.getElementById("adminSearchMateri").oninput = (e) => {
      const q = e.target.value.toLowerCase().trim();
      const filtered = allMaterials.filter(
        (m) =>
          (m.judul || "").toLowerCase().includes(q) ||
          (m.tahap_pjbl || "").toLowerCase().includes(q) ||
          (m.nama_guru || "").toLowerCase().includes(q) ||
          (m.nama_kelas || "").toLowerCase().includes(q),
      );
      renderTable(filtered);
    };

    document.getElementById("btnCloseAdminPreview").onclick = () => {
      document.getElementById("adminPreviewModal").classList.add("hidden");
    };
    document.getElementById("btnDoneAdminPreview").onclick = () => {
      document.getElementById("adminPreviewModal").classList.add("hidden");
    };

    document.getElementById("adminMateriTableBody").onclick = (e) => {
      const btn = e.target.closest("[data-view]");
      if (!btn) return;
      const m = allMaterials.find((item) => item.id == btn.dataset.view);
      if (!m) return;

      document.getElementById("admTag").textContent =
        `Pertemuan ${m.pertemuan} · ${m.tahap_pjbl} · ${m.level_kognitif}`;
      document.getElementById("admJudul").textContent = m.judul;
      document.getElementById("admMeta").textContent =
        `Guru: ${m.nama_guru || "Administrator"} | Target: ${m.nama_kelas ? `${m.nama_kelas} (${m.kelompok_kelas || "-"})` : "Semua Kelas"}`;
      document.getElementById("admDeskripsi").textContent =
        m.deskripsi || "Tidak ada deskripsi singkat.";
      document.getElementById("admKonten").textContent =
        m.konten || "Tidak ada uraian materi.";

      const admMedia = document.getElementById("admMedia");
      const admMediaLinks = document.getElementById("admMediaLinks");
      const links = [];
      if (m.video_url) {
        const vUrl = apiUrl(m.video_url);
        links.push(
          `<a href="${escapeHTML(vUrl)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-50 text-red-700 hover:bg-red-100 text-xs font-semibold">▶ Buka Video Pembelajaran ↗</a>`,
        );
      }
      if (m.pdf_url) {
        const pUrl = apiUrl(m.pdf_url);
        links.push(
          `<a href="${escapeHTML(pUrl)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 text-amber-800 hover:bg-amber-100 text-xs font-semibold">📄 Buka / Unduh PDF ↗</a>`,
        );
      }
      if (links.length) {
        admMediaLinks.innerHTML = links.join("");
        admMedia.classList.remove("hidden");
      } else {
        admMedia.classList.add("hidden");
      }

      document.getElementById("adminPreviewModal").classList.remove("hidden");
    };
  }

  function renderTable(list) {
    const tbody = document.getElementById("adminMateriTableBody");
    if (!tbody) return;

    if (!list.length) {
      tbody.innerHTML = `
        <tr>
          <td colspan="7" class="p-8 text-center text-gray-400">
            Tidak ada materi pembelajaran yang ditemukan.
          </td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = list
      .map(
        (m) => `
      <tr class="hover:bg-gray-50 transition">
        <td class="p-4 text-center font-bold text-blue-600">
          <span class="w-8 h-8 rounded-full bg-blue-50 flex items-center justify-center mx-auto">${m.pertemuan}</span>
        </td>
        <td class="p-4">
          <div class="font-semibold text-gray-800">${escapeHTML(m.judul)}</div>
          <div class="text-xs text-gray-400 line-clamp-1">${escapeHTML(m.deskripsi || "")}</div>
          <div class="flex gap-1.5 mt-1">
            ${m.video_url ? `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-red-50 text-red-600 border border-red-100">${lucideIcon("play", "w-3 h-3")} Video</span>` : ""}
            ${m.pdf_url ? `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-100">${lucideIcon("file-text", "w-3 h-3")} PDF</span>` : ""}
          </div>
        </td>
        <td class="p-4">
          <span class="inline-block px-2.5 py-1 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700 border border-indigo-100">
            ${escapeHTML(m.tahap_pjbl)}
          </span>
        </td>
        <td class="p-4">
          <span class="inline-block px-2 py-0.5 rounded text-xs font-semibold bg-gray-100 text-gray-700">
            ${escapeHTML(m.level_kognitif)}
          </span>
        </td>
        <td class="p-4 text-xs font-medium text-gray-700">
          ${escapeHTML(m.nama_guru || "Administrator")}
        </td>
        <td class="p-4 text-xs">
          ${
            m.nama_kelas
              ? `<span class="font-semibold text-gray-800">${escapeHTML(m.nama_kelas)}</span> <span class="text-xs text-gray-500">(${escapeHTML(m.kelompok_kelas || "-")})</span>`
              : `<span class="text-gray-400 italic">Semua Kelas</span>`
          }
        </td>
        <td class="p-4 text-right">
          <button type="button" data-view="${m.id}" class="text-blue-600 hover:text-blue-800 text-xs font-semibold underline">
            Lihat Detail
          </button>
        </td>
      </tr>
    `,
      )
      .join("");
  }

  try {
    await loadData();
    renderPage();
  } catch (error) {
    container.innerHTML = `
      <div class="bg-red-50 border border-red-200 text-red-700 rounded-xl p-6">
        <h3 class="font-bold">Gagal memuat monitoring materi</h3>
        <p class="text-sm mt-1">${escapeHTML(error.message)}</p>
      </div>
    `;
  }
}

//
// 3. INTEGRASI HALAMAN DAFTAR MATERI SISWA
//
function getSelectedCourseContext() {
  const urlParams = new URLSearchParams(window.location.search);
  const urlClassId = (urlParams.get("classId") || urlParams.get("class_id") || "").trim();
  const urlMapel = (urlParams.get("mapel") || "").trim();
  const urlGuruId = (urlParams.get("guruId") || urlParams.get("guru_id") || "").trim();

  if (urlClassId && urlClassId !== "undefined" && urlClassId !== "null") {
    sessionStorage.setItem("selectedClassId", urlClassId);
  }
  if (urlMapel) {
    sessionStorage.setItem("selectedMapel", urlMapel);
  }
  if (urlGuruId && urlGuruId !== "undefined" && urlGuruId !== "null") {
    sessionStorage.setItem("selectedGuruId", urlGuruId);
    sessionStorage.setItem("selectedSubject", urlGuruId);
  }

  const rawClassId = urlClassId || sessionStorage.getItem("selectedClassId") || "";
  const rawGuruId = urlGuruId || sessionStorage.getItem("selectedGuruId") || "";
  const classId = rawClassId && rawClassId !== "undefined" && rawClassId !== "null" ? rawClassId : "";
  const guruId = rawGuruId && rawGuruId !== "undefined" && rawGuruId !== "null" ? rawGuruId : "";
  const mapel = (urlMapel || sessionStorage.getItem("selectedMapel") || "").trim();
  const guruNama = (sessionStorage.getItem("selectedGuruNama") || "").trim();

  const apiQs = new URLSearchParams();
  if (classId) apiQs.set("class_id", classId);
  if (mapel) apiQs.set("mapel", mapel);
  if (guruId) apiQs.set("guru_id", guruId);

  const linkQs = new URLSearchParams();
  if (classId) linkQs.set("classId", classId);
  if (mapel) linkQs.set("mapel", mapel);
  if (guruId) linkQs.set("guruId", guruId);

  return {
    classId,
    mapel,
    guruId,
    guruNama,
    apiQueryString: apiQs.toString() ? `?${apiQs.toString()}` : "",
    linkQueryString: linkQs.toString() ? `?${linkQs.toString()}` : "",
    linkSuffix: linkQs.toString() ? `&${linkQs.toString()}` : "",
  };
}

async function initMateriSiswaPage() {
  const container = document.getElementById("materi-container");
  if (!container) return;

  const ctx = getSelectedCourseContext();
  const selectedMapel = ctx.mapel;
  const selectedGuruId = ctx.guruId;
  const API = apiUrl(`/api/materials${ctx.apiQueryString}`);
  const token = sessionStorage.getItem("token");

  if (!token) {
    window.location.href = "../index.html";
    return;
  }

  function escapeHTML(str) {
    return String(str ?? "").replace(
      /[&<>"']/g,
      (char) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#039;",
        })[char],
    );
  }

  // Pengecekan awal kelompok kontrol dari session
  if (sessionStorage.getItem("kelompok") === "kontrol") {
    container.innerHTML = `
      <div class="bg-yellow-50 border border-yellow-200 rounded-2xl p-8 max-w-3xl">
        <div class="flex items-center gap-4 mb-4">
          <div class="w-12 h-12 rounded-xl bg-yellow-100 text-yellow-700 flex items-center justify-center text-2xl font-bold">⚠️</div>
          <div>
            <h2 class="text-xl font-bold text-yellow-800">Akses Materi Pembelajaran Dibatasi</h2>
            <p class="text-xs text-yellow-600 mt-0.5">Kelompok Kontrol Penelitian</p>
          </div>
        </div>
        <p class="text-sm text-yellow-700 leading-relaxed">
          Sesuai rancangan metodologi penelitian, akun peserta didik kelompok kontrol tidak menerima modul pembelajaran daring selama masa perlakuan. Silakan mengakses menu <b>Tes</b> untuk evaluasi berkala dan menu <b>Nilai</b> untuk memantau hasil capaian belajar Anda.
        </p>
        <div class="mt-6 flex gap-3">
          <a href="tes.html" class="bg-yellow-600 hover:bg-yellow-700 text-white font-semibold text-sm px-5 py-2.5 rounded-xl transition">
            Buka Menu Tes →
          </a>
          <a href="dashboard.html" class="border border-yellow-300 hover:bg-yellow-100 text-yellow-800 font-semibold text-sm px-5 py-2.5 rounded-xl transition">
            Kembali ke Dashboard
          </a>
        </div>
      </div>
    `;
    return;
  }

  try {
    container.innerHTML =
      "<p class='text-gray-500'>Memuat daftar materi pembelajaran...</p>";

    const res = await fetch(API, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    const result = await res.json().catch(() => ({}));

    // Tangani jika backend memblokir kelompok kontrol
    if (
      res.status === 403 &&
      (result.kelompok === "Kontrol" ||
        (result.message && result.message.includes("kontrol")))
    ) {
      sessionStorage.setItem("kelompok", "kontrol");
      container.innerHTML = `
        <div class="bg-yellow-50 border border-yellow-200 rounded-2xl p-8 max-w-3xl">
          <div class="flex items-center gap-4 mb-4">
            <div class="w-12 h-12 rounded-xl bg-yellow-100 text-yellow-700 flex items-center justify-center text-2xl font-bold">⚠️</div>
            <div>
              <h2 class="text-xl font-bold text-yellow-800">Akses Materi Pembelajaran Dibatasi</h2>
              <p class="text-xs text-yellow-600 mt-0.5">Kelompok Kontrol Penelitian</p>
            </div>
          </div>
          <p class="text-sm text-yellow-700 leading-relaxed">
            ${escapeHTML(result.message)}
          </p>
          <div class="mt-6 flex gap-3">
            <a href="tes.html" class="bg-yellow-600 hover:bg-yellow-700 text-white font-semibold text-sm px-5 py-2.5 rounded-xl transition">
              Buka Menu Tes →
            </a>
          </div>
        </div>
      `;
      return;
    }

    if (!res.ok) {
      throw new Error(result.message || "Gagal memuat materi.");
    }

    const list = result.data || [];
    const studentClass = result.kelas || {};
    const activeMapelLabel = result.active_mapel || selectedMapel || "";
    const activeGuruLabel = (list[0] && list[0].nama_guru) || ctx.guruNama || "";

    if (!list.length) {
      container.innerHTML = `
        <div class="bg-white rounded-2xl p-8 border text-center max-w-2xl">
          <div class="text-4xl mb-3">📖</div>
          <h3 class="font-bold text-gray-800 text-lg">Belum Ada Materi Pembelajaran</h3>
          <p class="text-sm text-gray-500 mt-1">Guru pengampu${activeGuruLabel ? ` <b>${escapeHTML(activeGuruLabel)}</b>` : ""}${activeMapelLabel ? ` (${escapeHTML(activeMapelLabel)})` : ""} belum mengunggah materi pembelajaran untuk kelas Anda.</p>
          <a href="dashboard.html" class="inline-block mt-4 text-xs font-semibold text-blue-600 hover:underline">← Ganti Mapel / Guru</a>
        </div>
      `;
      return;
    }

    container.innerHTML = `
      <div class="mb-6">
        <div class="flex items-center justify-between gap-2 mb-2 flex-wrap">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
              ${escapeHTML(studentClass.nama_kelas ? `Kelas ${studentClass.nama_kelas}` : studentClass.nama ? `Kelas ${studentClass.nama}` : "Kelas Eksperimen")}
            </span>
            ${activeMapelLabel ? `<span class="text-xs font-bold px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-800">${escapeHTML(activeMapelLabel)}</span>` : ""}
            ${activeGuruLabel ? `<span class="text-xs font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800">Guru: ${escapeHTML(activeGuruLabel)}</span>` : ""}
            <span class="text-xs font-bold px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800">
              Project-Based Learning
            </span>
          </div>
          <a href="dashboard.html" class="text-xs font-semibold text-blue-600 hover:underline">← Ganti Mapel / Guru</a>
        </div>
        <h1 class="text-3xl font-bold text-gray-800">Materi Pembelajaran${activeMapelLabel ? ` — ${escapeHTML(activeMapelLabel)}` : ""}</h1>
        <p class="text-gray-500 text-sm mt-1">Materi tersusun sistematis khusus untuk mata pelajaran dan guru pengampu yang dipilih.</p>
      </div>

      <div class="space-y-4 max-w-3xl">
        ${list
          .map((m) => {
            const isUnlocked = m.is_unlocked !== false;
            const isCompleted = Boolean(m.is_completed);

            if (!isUnlocked) {
              return `
              <div class="flex items-start gap-4 bg-gray-50 rounded-2xl border border-gray-200 p-5 opacity-70 cursor-not-allowed select-none">
                <div class="w-12 h-12 rounded-xl bg-gray-200 text-gray-500 font-bold flex items-center justify-center flex-shrink-0">
                  ${lucideIcon("lock", "w-5 h-5")}
                </div>
                <div class="flex-1 min-w-0">
                  <div class="flex items-center gap-2 mb-1 flex-wrap">
                    <span class="text-xs font-medium text-gray-500 bg-gray-200 px-2.5 py-0.5 rounded-full">
                      Pertemuan ${m.pertemuan} · Terkunci
                    </span>
                    <span class="text-xs font-medium text-gray-500 bg-gray-100 px-2 py-0.5 rounded">
                      ${escapeHTML(m.level_kognitif)}
                    </span>
                  </div>
                  <h3 class="font-bold text-gray-600 text-base">
                    ${escapeHTML(m.judul)}
                  </h3>
                  <p class="text-xs text-amber-700 mt-1 font-medium">
                    Selesaikan kuis formatif Pertemuan ${Math.max(1, Number(m.pertemuan) - 1)} terlebih dahulu untuk membuka pertemuan ini.
                  </p>
                </div>
                <div class="text-gray-400 text-sm self-center font-semibold">
                  🔒
                </div>
              </div>
            `;
            }

            return `
            <a href="modul.html?id=${m.id}${ctx.linkSuffix}"
               class="flex items-start gap-4 bg-white rounded-2xl shadow-sm border ${isCompleted ? "border-emerald-200" : "border-gray-100"} p-5 hover:shadow-md hover:border-blue-200 transition group">
              <div class="w-12 h-12 rounded-xl ${isCompleted ? "bg-emerald-50 text-emerald-600 group-hover:bg-emerald-600" : "bg-blue-50 text-blue-600 group-hover:bg-blue-600"} group-hover:text-white font-bold flex items-center justify-center text-lg flex-shrink-0 transition">
                ${m.pertemuan}
              </div>
              <div class="flex-1 min-w-0">
                <div class="flex items-center gap-2 mb-1 flex-wrap">
                  <span class="text-xs font-medium text-indigo-600 bg-indigo-50 px-2.5 py-0.5 rounded-full">
                    ${escapeHTML(m.tahap_pjbl)}
                  </span>
                  <span class="text-xs font-medium text-gray-500 bg-gray-100 px-2 py-0.5 rounded">
                    ${escapeHTML(m.level_kognitif)}
                  </span>
                  ${
                    isCompleted
                      ? `<span class="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">${lucideIcon("check-circle-2", "w-3.5 h-3.5")} Selesai Kuis</span>`
                      : `<span class="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-0.5 rounded-full">${lucideIcon("unlock", "w-3.5 h-3.5")} Terbuka</span>`
                  }
                </div>
                <h3 class="font-bold text-gray-800 group-hover:text-blue-600 text-base transition">
                  ${escapeHTML(m.judul)}
                </h3>
                <p class="text-xs text-gray-500 mt-1 line-clamp-2 leading-relaxed">
                  ${escapeHTML(m.deskripsi || "Pelajari konsep dan instruksi praktikum pertemuan ini.")}
                </p>
              </div>
              <div class="text-gray-400 group-hover:text-blue-600 group-hover:translate-x-1 font-bold text-lg self-center transition">
                →
              </div>
            </a>
          `;
          })
          .join("")}
      </div>
    `;
  } catch (error) {
    container.innerHTML = `
      <div class="bg-red-50 border border-red-200 text-red-700 rounded-xl p-6 max-w-2xl">
        <h3 class="font-bold">Gagal mengambil materi</h3>
        <p class="text-sm mt-1">${escapeHTML(error.message)}</p>
      </div>
    `;
  }
}

//
// 4. INTEGRASI HALAMAN DETAIL MODUL MATERI SISWA
//
async function initModulSiswaPage() {
  const container = document.getElementById("modul-content");
  if (!container) return;

  const ctx = getSelectedCourseContext();
  const selectedMapel = ctx.mapel;
  const selectedGuruId = ctx.guruId;
  const API = apiUrl(`/api/materials${ctx.apiQueryString}`);
  const token = sessionStorage.getItem("token");

  if (!token) {
    window.location.href = "../index.html";
    return;
  }

  function escapeHTML(str) {
    return String(str ?? "").replace(
      /[&<>"']/g,
      (char) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#039;",
        })[char],
    );
  }

  // Pengecekan awal kelompok kontrol
  if (sessionStorage.getItem("kelompok") === "kontrol") {
    container.innerHTML = `
      <div class="bg-yellow-50 border border-yellow-200 rounded-2xl p-8 max-w-3xl mx-auto my-8">
        <h2 class="text-xl font-bold text-yellow-800 mb-2">Akses Dibatasi</h2>
        <p class="text-sm text-yellow-700">
          Siswa kelompok kontrol tidak memiliki akses ke modul materi pembelajaran selama masa perlakuan penelitian.
        </p>
        <a href="tes.html" class="inline-block mt-4 bg-yellow-600 text-white font-semibold text-sm px-5 py-2.5 rounded-xl">
          Ke Halaman Tes
        </a>
      </div>
    `;
    return;
  }

  const urlParams = new URLSearchParams(window.location.search);
  let materialId = urlParams.get("id");

  try {
    container.innerHTML =
      "<p class='text-gray-500 text-center py-12'>Memuat isi modul pembelajaran...</p>";

    // Jika ID belum ada di URL, ambil materi pertama
    if (!materialId) {
      const allRes = await fetch(API, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const allData = await allRes.json();
      if (allData.success && allData.data && allData.data.length > 0) {
        materialId = allData.data[0].id;
      } else {
        container.innerHTML = `
          <div class="max-w-2xl mx-auto text-center py-12">
            <h3 class="text-lg font-bold text-gray-800">Belum Ada Materi Pembelajaran</h3>
            <a href="materi.html" class="text-blue-600 text-sm mt-3 inline-block">← Kembali ke daftar materi</a>
          </div>
        `;
        return;
      }
    }

    const detailQs = selectedGuruId ? `?guru_id=${encodeURIComponent(selectedGuruId)}` : "";
    const res = await fetch(apiUrl(`/api/materials/${materialId}${detailQs}`), {
      headers: { Authorization: `Bearer ${token}` },
    });

    const result = await res.json().catch(() => ({}));

    if (res.status === 403) {
      const isLocked = Boolean(result.locked);
      container.innerHTML = `
        <div class="${isLocked ? "bg-amber-50 border-amber-200" : "bg-yellow-50 border-yellow-200"} border rounded-2xl p-8 max-w-3xl mx-auto my-8">
          <div class="flex items-center gap-3 mb-2">
            <span class="text-2xl">${isLocked ? "🔒" : "⚠️"}</span>
            <h2 class="text-xl font-bold ${isLocked ? "text-amber-900" : "text-yellow-800"}">
              ${isLocked ? "Materi Pertemuan Masih Terkunci" : "Akses Ditolak"}
            </h2>
          </div>
          <p class="text-sm ${isLocked ? "text-amber-800" : "text-yellow-700"}">${escapeHTML(result.message)}</p>
          <a href="materi.html" class="inline-block mt-4 bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 py-2 rounded-xl text-sm transition">← Kembali ke daftar materi</a>
        </div>
      `;
      return;
    }

    if (!res.ok || !result.data) {
      throw new Error(result.message || "Materi tidak ditemukan.");
    }

    const m = result.data;

    function getYouTubeEmbedUrl(url) {
      if (!url) return null;
      const match = String(url).match(
        /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/,
      );
      return match ? `https://www.youtube.com/embed/${match[1]}` : null;
    }

    const FORMATIVE_QUIZZES = {
      1: [
        {
          q: "Komponen apa saja yang terintegrasi di dalam sebuah chip mikrokontroler?",
          opts: [
            "Hanya CPU tanpa memori",
            "CPU, RAM, ROM/Flash, timer, dan jalur I/O",
            "Monitor, keyboard, dan harddisk eksternal",
          ],
          ans: 1,
        },
        {
          q: "Perbedaan utama mikrokontroler dengan mikroprosesor konvensional adalah...",
          opts: [
            "Mikrokontroler dirancang untuk tugas kendali spesifik pada sistem tertanam",
            "Mikrokontroler hanya bisa menjalankan sistem operasi Windows",
            "Mikroprosesor tidak membutuhkan daya listrik",
          ],
          ans: 0,
        },
      ],
      2: [
        {
          q: "Chip mikrokontroler utama yang digunakan pada board Arduino Uno adalah...",
          opts: ["ATmega328P", "Intel Core i5", "ESP8266"],
          ans: 0,
        },
        {
          q: "Berapa jumlah pin input analog (A0–A5) pada papan Arduino Uno?",
          opts: ["4 pin", "6 pin", "14 pin"],
          ans: 1,
        },
      ],
      3: [
        {
          q: "Bahasa pemrograman yang digunakan untuk menulis sketch di Arduino IDE berbasis pada...",
          opts: ["HTML dan CSS", "C/C++", "SQL"],
          ans: 1,
        },
        {
          q: "Sebelum mengunggah program ke Arduino Uno, pengaturan penting di menu Tools adalah...",
          opts: [
            "Memilih jenis Board dan Port (COM) yang sesuai",
            "Mengubah ukuran font editor",
            "Menghapus driver USB",
          ],
          ans: 0,
        },
      ],
      4: [
        {
          q: "Fungsi pada sketch Arduino yang hanya dijalankan satu kali saat board dinyalakan atau di-reset adalah...",
          opts: ["void loop()", "void setup()", "void delay()"],
          ans: 1,
        },
        {
          q: "Fungsi yang dijalankan berulang-ulang secara terus-menerus selama Arduino menyala adalah...",
          opts: ["void setup()", "void main()", "void loop()"],
          ans: 2,
        },
        {
          q: "Tipe data di Arduino yang digunakan untuk menyimpan bilangan bulat adalah...",
          opts: ["int", "float", "String"],
          ans: 0,
        },
      ],
      5: [
        {
          q: "Perintah untuk mengatur mode pin digital sebagai keluaran (output) adalah...",
          opts: ["digitalRead(pin)", "pinMode(pin, OUTPUT)", "analogRead(pin)"],
          ans: 1,
        },
        {
          q: "Fungsi Arduino yang digunakan untuk MEMBACA status input biner (HIGH/LOW) pada pin digital adalah...",
          opts: [
            "digitalWrite(pin, value)",
            "digitalRead(pin)",
            "pinMode(pin, OUTPUT)",
          ],
          ans: 1,
        },
        {
          q: "Untuk menyalakan LED yang terhubung ke pin digital 13, perintah yang tepat adalah...",
          opts: [
            "digitalWrite(13, HIGH);",
            "digitalRead(13);",
            "analogWrite(13, LOW);",
          ],
          ans: 0,
        },
      ],
      6: [
        {
          q: "Komponen yang berfungsi mendeteksi besaran fisik seperti jarak, cahaya, atau suhu disebut...",
          opts: ["Aktuator", "Sensor", "Resistor"],
          ans: 1,
        },
        {
          q: "Modul relay pada rangkaian Arduino berperan sebagai...",
          opts: [
            "Aktuator saklar elektrik untuk mengendalikan beban listrik",
            "Sensor pendeteksi cahaya",
            "Sumber tegangan baterai",
          ],
          ans: 0,
        },
        {
          q: "Sensor ultrasonik HC-SR04 pada proyek Arduino umumnya digunakan untuk mengukur...",
          opts: [
            "Suhu ruangan",
            "Jarak objek menggunakan gelombang suara",
            "Intensitas cahaya",
          ],
          ans: 1,
        },
      ],
      7: [
        {
          q: "Tahap pengujian kestabilan suplai daya dan debugging sketch sebelum presentasi termasuk dalam tahap...",
          opts: ["Orientasi masalah", "Monitoring proyek", "Instalasi awal"],
          ans: 1,
        },
        {
          q: "Jika relay pada prototipe Smart Home tidak merespon saat sensor aktif, langkah debugging pertama yang tepat adalah...",
          opts: [
            "Memeriksa koneksi wiring pin dan memantau nilai sensor di Serial Monitor",
            "Mengganti kabel USB dengan kabel HDMI",
            "Menghapus fungsi setup()",
          ],
          ans: 0,
        },
        {
          q: "Fungsi Serial.begin(9600) pada tahap pengujian proyek berguna untuk...",
          opts: [
            "Memulai komunikasi serial antara Arduino dan komputer untuk debugging",
            "Mematikan lampu LED secara otomatis",
            "Mereset board Arduino setiap detik",
          ],
          ans: 0,
        },
      ],
      8: [
        {
          q: "Tujuan utama tahap presentasi dan evaluasi pada model pembelajaran PjBL adalah...",
          opts: [
            "Menguji prototipe, merefleksikan kendala serta solusi, dan mengevaluasi hasil belajar",
            "Menghapus seluruh kode proyek",
            "Menghindari kerja kelompok",
          ],
          ans: 0,
        },
        {
          q: "Aspek yang dievaluasi dalam penilaian proyek Smart Home Controller meliputi...",
          opts: [
            "Kesesuaian rangkaian, fungsi program, dan kemampuan menjelaskan cara kerja prototipe",
            "Hanya warna kabel jumper yang digunakan",
            "Kecepatan mengetik tanpa menguji alat",
          ],
          ans: 0,
        },
      ],
    };

    const pertNum = Number(m.pertemuan);
    let quizQuestions = [];
    try {
      const mqRes = await fetch(apiUrl(`/api/materials/${m.id}/quiz`), {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (mqRes.ok) {
        const mqData = await mqRes.json();
        if (mqData.success && Array.isArray(mqData.data)) {
          quizQuestions = mqData.data.map((q) => ({
            q: q.pertanyaan,
            opts: [q.opsi_a, q.opsi_b, q.opsi_c, q.opsi_d],
            ans: 0,
            id: q.id,
          }));
        }
      }
    } catch (e) {}

    // Ambil ringkasan akumulasi kuis formatif siswa dari backend
    let quizSummary = {
      total_benar: 0,
      total_soal_keseluruhan: 20,
      total_pertemuan: typeof allMaterials !== "undefined" && Array.isArray(allMaterials) ? allMaterials.length : 0,
      pertemuan_selesai: 0,
      nilai_akumulasi: 0,
      per_pertemuan: [],
    };
    try {
      const qMapel = m.mapel || selectedMapel || "";
      const qGuruId = m.guru_id || selectedGuruId || "";
      const qParams = new URLSearchParams();
      if (qMapel) qParams.set("mapel", qMapel);
      if (qGuruId) qParams.set("guru_id", String(qGuruId));
      const qSummaryUrl = qParams.toString()
        ? `/api/quiz/summary?${qParams.toString()}`
        : "/api/quiz/summary";
      const qRes = await fetch(apiUrl(qSummaryUrl), {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (qRes.ok) {
        const qData = await qRes.json();
        if (qData.success && qData.data) quizSummary = qData.data;
      }
    } catch (e) {}

    const prevAttempt = (quizSummary.per_pertemuan || []).find(
      (r) => Number(r.pertemuan) === pertNum,
    );
    let savedAnswers = [];
    if (prevAttempt?.answers_json) {
      try {
        savedAnswers = JSON.parse(prevAttempt.answers_json);
      } catch (e) {}
    }

    const rawVideoUrl = m.video_url ? apiUrl(m.video_url) : null;
    const ytEmbed = getYouTubeEmbedUrl(rawVideoUrl);

    let videoSectionHtml = "";
    if (ytEmbed) {
      videoSectionHtml = `
        <div class="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden mb-6">
          <div class="aspect-video bg-black">
            <iframe
              class="w-full h-full"
              src="${escapeHTML(ytEmbed)}"
              title="Video Pembelajaran Pertemuan ${m.pertemuan}"
              frameborder="0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowfullscreen>
            </iframe>
          </div>
          <div class="px-5 py-3 bg-gray-50 flex flex-wrap items-center justify-between gap-2 border-t">
            <span class="text-xs font-medium text-gray-600">Video Pembelajaran Pertemuan ${m.pertemuan}: ${escapeHTML(m.judul)}</span>
            <a href="${escapeHTML(rawVideoUrl)}" target="_blank" rel="noopener noreferrer"
               class="inline-flex items-center gap-1.5 text-xs font-semibold text-red-600 hover:text-red-700 bg-red-50 hover:bg-red-100 px-3 py-1.5 rounded-lg transition">
              ▶ Tonton langsung di YouTube ↗
            </a>
          </div>
        </div>
      `;
    } else if (rawVideoUrl) {
      videoSectionHtml = `
        <div class="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden mb-6">
          <div class="aspect-video bg-black">
            <video controls class="w-full h-full" src="${escapeHTML(rawVideoUrl)}"></video>
          </div>
          <div class="px-5 py-3 bg-gray-50 flex items-center justify-between border-t">
            <span class="text-xs font-medium text-gray-600">Video Pembelajaran Pertemuan ${m.pertemuan}</span>
            <a href="${escapeHTML(rawVideoUrl)}" target="_blank" rel="noopener noreferrer" class="text-xs font-semibold text-blue-600 hover:underline">Buka Video ↗</a>
          </div>
        </div>
      `;
    } else {
      videoSectionHtml = `
        <div class="bg-gradient-to-br from-gray-900 to-indigo-950 aspect-video rounded-2xl mb-6 flex flex-col items-center justify-center text-white p-6 shadow-md border border-indigo-900/30">
          <div class="w-16 h-16 rounded-full bg-blue-600/80 flex items-center justify-center text-3xl mb-3 shadow-lg">▶</div>
          <p class="font-semibold text-lg text-center">Video Penjelasan Modul Pertemuan ${m.pertemuan}</p>
          <p class="text-xs text-gray-400 mt-1">Video pembelajaran belum tersedia</p>
        </div>
      `;
    }

    const rawPdfUrl = m.pdf_url ? apiUrl(m.pdf_url) : null;
    const pdfSectionHtml = rawPdfUrl
      ? `
      <div class="bg-amber-50 border border-amber-200 rounded-2xl p-5 mb-6 flex flex-wrap items-center justify-between gap-4">
        <div class="flex items-center gap-3">
          <span class="text-2xl">📄</span>
          <div>
            <h3 class="font-bold text-amber-900 text-sm">Dokumen Modul PDF</h3>
            <p class="text-xs text-amber-700">Unduh atau baca bahan ajar PDF untuk Pertemuan ${m.pertemuan}.</p>
          </div>
        </div>
        <a href="${escapeHTML(rawPdfUrl)}" target="_blank" rel="noopener noreferrer"
           class="bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs px-4 py-2 rounded-xl transition">
          Buka / Unduh PDF ↗
        </a>
      </div>
    `
      : "";

    container.innerHTML = `
      <div class="max-w-4xl mx-auto">
        <a href="materi.html${ctx.linkQueryString}" class="text-blue-600 hover:text-blue-800 text-sm font-semibold flex items-center gap-1 mb-4">
          ← Kembali ke daftar materi
        </a>

        <div class="flex items-center gap-2 mb-2">
          <span class="text-xs font-bold px-3 py-1 rounded-full bg-blue-100 text-blue-800">
            Pertemuan ${m.pertemuan}
          </span>
          <span class="text-xs font-bold px-3 py-1 rounded-full bg-indigo-100 text-indigo-800">
            ${escapeHTML(m.tahap_pjbl)}
          </span>
          <span class="text-xs font-bold px-3 py-1 rounded text-gray-700 bg-gray-100">
            ${escapeHTML(m.level_kognitif)}
          </span>
        </div>

        <h1 class="text-3xl font-bold text-gray-800 mb-6">
          ${escapeHTML(m.judul)}
        </h1>

        <!-- TUJUAN PEMBELAJARAN -->
        <div class="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 mb-6">
          <h2 class="font-bold text-gray-800 mb-2 flex items-center gap-2">
            <span>🎯</span> Tujuan Pembelajaran
          </h2>
          <p class="text-sm text-gray-600 leading-relaxed">
            ${escapeHTML(m.deskripsi || "Siswa memahami konsep teoritis dan terampil mengimplementasikan instruksi mikrokontroler Arduino Uno sesuai tahapan PjBL.")}
          </p>
        </div>

        <!-- VIDEO PEMBELAJARAN -->
        ${videoSectionHtml}

        <!-- PDF MATERI (JIKA TERSEDIA) -->
        ${pdfSectionHtml}

        <!-- URAIAN MATERI -->
        <div class="bg-white rounded-2xl shadow-sm border border-gray-100 p-8 mb-6">
          <h2 class="text-xl font-bold text-gray-800 mb-4 pb-2 border-b flex items-center gap-2">
            <span>📖</span> Uraian Materi
          </h2>
          <div class="text-gray-700 text-sm leading-relaxed whitespace-pre-wrap font-sans">
            ${escapeHTML(m.konten || "Uraian materi belum diunggah oleh Guru Wali.")}
          </div>
        </div>

        <!-- PRAKTIK PEMROGRAMAN -->
        <div class="bg-blue-50 border border-blue-200 rounded-2xl p-6 mb-6 text-sm text-blue-900">
          <h3 class="font-bold text-base mb-1 flex items-center gap-2">
            <span>⚙️</span> Petunjuk Praktik & Eksperimen
          </h3>
          <p class="text-xs text-blue-800 leading-relaxed mt-1">
            Buka perangkat lunak <b>Arduino IDE</b> pada komputer lab Anda. Rangkai komponen mikrokontroler Arduino Uno pada breadboard sesuai skema pertemuan ini, ketikkan sketch program dengan teliti, periksa port COM dan jenis board, lalu klik tombol <b>Upload</b>.
          </p>
        </div>

        <!-- KUIS FORMATIF INTERAKTIF (AKUMULASI 8 PERTEMUAN / 20 SOAL) -->
        <div class="bg-white rounded-2xl shadow-sm border border-gray-100 p-8 mb-8">
          <div class="flex flex-wrap items-center justify-between gap-2 mb-4 pb-3 border-b">
            <div>
              <h2 class="font-bold text-gray-800 text-lg flex items-center gap-2">
                <span>📝</span> Kuis Formatif Pertemuan ${m.pertemuan}
              </h2>
              <p class="text-xs text-gray-500 mt-0.5">
                ${quizQuestions.length} soal kuis formatif materi ini
              </p>
            </div>
            <div id="quizAccumBadge" class="text-xs font-semibold px-3 py-1.5 rounded-xl bg-blue-50 text-blue-700 border border-blue-100">
              Akumulasi: ${quizSummary.nilai_akumulasi} (${quizSummary.total_benar}/20 benar · ${quizSummary.pertemuan_selesai}/8 pert.)
            </div>
          </div>

          <form id="formativeQuizForm" class="space-y-5">
            ${quizQuestions
              .map(
                (item, idx) => `
              <div class="p-4 rounded-xl border border-gray-100 bg-gray-50/50">
                <p class="text-sm font-semibold text-gray-800 mb-3">${idx + 1}. ${escapeHTML(item.q)}</p>
                <div class="space-y-2 text-sm">
                  ${item.opts
                    .map((opt, optIdx) => {
                      const checked =
                        savedAnswers[idx] === optIdx ? "checked" : "";
                      const disabledAttr = prevAttempt ? "disabled" : "";
                      return `
                      <label class="flex items-center p-2.5 bg-white border rounded-xl ${prevAttempt ? "opacity-80 cursor-not-allowed" : "hover:bg-blue-50/40 cursor-pointer"} transition">
                        <input type="radio" name="fq_${idx}" value="${optIdx}" ${checked} ${disabledAttr} class="mr-2.5">
                        <span>${String.fromCharCode(65 + optIdx)}. ${escapeHTML(opt)}</span>
                      </label>
                    `;
                    })
                    .join("")}
                </div>
              </div>
            `,
              )
              .join("")}

            <div class="flex flex-wrap items-center gap-3">
              ${
                prevAttempt
                  ? `<span class="inline-flex items-center gap-1.5 bg-emerald-100 text-emerald-800 font-semibold py-2.5 px-5 rounded-xl text-sm">✓ Kuis Sudah Dikerjakan (Jawaban Terkunci)</span>`
                  : `<button type="submit" id="btnSubmitQuiz" class="bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2.5 px-6 rounded-xl text-sm transition">Simpan &amp; Cek Jawaban</button>`
              }
              <a href="nilai.html" class="text-xs font-semibold text-blue-600 hover:underline">Lihat Rekap Nilai →</a>
            </div>
          </form>

          <div id="quizResult" class="${prevAttempt ? "mt-4 p-4 rounded-xl text-sm bg-emerald-50 text-emerald-800 border border-emerald-200" : "hidden"}">
            ${prevAttempt ? `Skor Pertemuan ${m.pertemuan}: <b>${prevAttempt.score}</b> (${prevAttempt.correct_count}/${prevAttempt.total_questions} benar). Akumulasi 8 pertemuan: <b>${quizSummary.nilai_akumulasi}</b> (${quizSummary.total_benar}/20 soal benar).` : ""}
          </div>
        </div>
      </div>
    `;

    const quizForm = document.getElementById("formativeQuizForm");
    if (quizForm) {
      quizForm.onsubmit = async (e) => {
        e.preventDefault();
        const answers = [];
        for (let i = 0; i < quizQuestions.length; i++) {
          const picked = quizForm.querySelector(
            `input[name="fq_${i}"]:checked`,
          );
          if (!picked) {
            alert(
              `Silakan jawab semua soal terlebih dahulu (soal nomor ${i + 1} belum dijawab).`,
            );
            return;
          }
          answers.push(Number(picked.value));
        }

        const correctCount = quizQuestions.filter(
          (q, i) => answers[i] === q.ans,
        ).length;
        const btn = document.getElementById("btnSubmitQuiz");
        btn.disabled = true;
        btn.textContent = "Menyimpan...";

        try {
          const qRes = await fetch(apiUrl("/api/quiz/submit"), {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              pertemuan: pertNum,
              correct_count: correctCount,
              total_questions: quizQuestions.length,
              mapel: m.mapel || selectedMapel || null,
              guru_id: m.guru_id || selectedGuruId || null,
              answers,
            }),
          });
          const qData = await qRes.json();
          if (!qRes.ok || !qData.success) {
            throw new Error(qData.message || "Gagal menyimpan jawaban kuis.");
          }

          const s = qData.summary;
          const resBox = document.getElementById("quizResult");
          resBox.className =
            "mt-4 p-4 rounded-xl text-sm bg-emerald-50 text-emerald-800 border border-emerald-200";
          resBox.innerHTML = `
            <p class="font-semibold">Jawaban tersimpan! Skor Pertemuan ${pertNum}: <b>${qData.attempt.score}</b> (${correctCount}/${quizQuestions.length} benar).</p>
            <p class="text-xs mt-1">Akumulasi Kuis Formatif (8 Pertemuan): <b>${s.nilai_akumulasi}</b> (${s.total_benar} dari ${s.total_soal_keseluruhan} soal benar · ${s.pertemuan_selesai}/${s.total_pertemuan} pertemuan selesai).</p>
            ${pertNum < 8 ? `<a href="materi.html" class="inline-block mt-3 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs px-4 py-2 rounded-lg transition">Pertemuan ${pertNum + 1} sekarang terbuka! Lanjut ke Daftar Materi →</a>` : ""}
          `;

          const badge = document.getElementById("quizAccumBadge");
          if (badge) {
            badge.textContent = `Akumulasi: ${s.nilai_akumulasi} (${s.total_benar}/20 benar · ${s.pertemuan_selesai}/8 pert.)`;
          }

          // Kunci semua input & tombol setelah berhasil dikumpulkan (1x pengerjaan)
          quizForm.querySelectorAll('input[type="radio"]').forEach((inp) => {
            inp.disabled = true;
          });
          btn.disabled = true;
          btn.className =
            "bg-emerald-100 text-emerald-800 font-semibold py-2.5 px-5 rounded-xl text-sm cursor-not-allowed";
          btn.textContent = "✓ Jawaban Tersimpan & Terkunci";
        } catch (err) {
          alert(err.message || "Gagal menyimpan jawaban kuis.");
          btn.disabled = false;
          btn.textContent = "Simpan & Cek Jawaban";
        }
      };
    }
  } catch (error) {
    container.innerHTML = `
      <div class="bg-red-50 border border-red-200 text-red-700 rounded-xl p-6 max-w-2xl mx-auto my-8">
        <h3 class="font-bold">Gagal memuat modul</h3>
        <p class="text-sm mt-1">${escapeHTML(error.message)}</p>
        <a href="materi.html" class="inline-block mt-3 text-blue-600 text-sm font-semibold">← Kembali ke daftar materi</a>
      </div>
    `;
  }
}

//
// 5. INTEGRASI HALAMAN PROYEK GURU
//
async function initProyekGuruPage() {
  const container = document.getElementById("crud");
  if (!container) return;

  const API = apiUrl("/api/projects");
  const token = sessionStorage.getItem("token");

  if (!token) {
    window.location.href = "../index.html";
    return;
  }

  let projectsData = [];
  let classesData = [];

  function escapeHTML(str) {
    return String(str ?? "").replace(
      /[&<>"']/g,
      (char) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#039;",
        })[char],
    );
  }

  function formatTanggal(tglStr) {
    if (!tglStr) return "-";
    const parts = String(tglStr).slice(0, 10).split("-");
    if (parts.length < 3) return tglStr;
    const [y, m, d] = parts;
    const bulan = [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "Mei",
      "Jun",
      "Jul",
      "Agu",
      "Sep",
      "Okt",
      "Nov",
      "Des",
    ];
    const bIdx = parseInt(m, 10) - 1;
    return `${parseInt(d, 10)} ${bulan[bIdx] || m} ${y}`;
  }

  function isExpired(tglStr) {
    if (!tglStr) return false;
    const deadline = new Date(tglStr.slice(0, 10) + "T23:59:59");
    return deadline < new Date();
  }

  async function request(url, options = {}) {
    const isFormData = options.body instanceof FormData;
    const headers = {
      Authorization: `Bearer ${token}`,
      ...(options.headers || {}),
    };
    if (!isFormData && !headers["Content-Type"]) {
      headers["Content-Type"] = "application/json";
    }

    const res = await fetch(url, {
      ...options,
      headers,
    });

    if (res.status === 401 || res.status === 403) {
      alert("Sesi login berakhir atau akses ditolak.");
      sessionStorage.clear();
      window.location.href = "../index.html";
      throw new Error("Akses ditolak.");
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.message || "Terjadi kesalahan pada server.");
    }
    return data;
  }

  function showMessage(msg, type = "error") {
    const el = document.getElementById("proyek-message");
    if (!el) return;
    el.className =
      type === "success"
        ? "mb-4 p-4 rounded-xl bg-green-50 text-green-700 border border-green-200 text-sm"
        : "mb-4 p-4 rounded-xl bg-red-50 text-red-700 border border-red-200 text-sm";
    el.textContent = msg;
    el.classList.remove("hidden");
    setTimeout(() => el.classList.add("hidden"), 5000);
  }

  async function loadData() {
    try {
      const [projRes, clsRes] = await Promise.all([
        request(API),
        request(`${API}/kelas-options`),
      ]);
      projectsData = projRes.data || [];
      classesData = clsRes.data || [];
    } catch (err) {
      console.error("Load data proyek guru gagal:", err);
      throw err;
    }
  }

  function renderPage() {
    const totalProyek = projectsData.length;
    const proyekAktif = projectsData.filter((p) => p.status === "aktif").length;
    const totalSubmissions = projectsData.reduce(
      (acc, p) => acc + (Number(p.total_submissions) || 0),
      0,
    );

    container.innerHTML = `
      <div class="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
        <div>
          <h1 class="text-3xl font-bold text-gray-800">Kelola Proyek Pembelajaran</h1>
          <p class="text-gray-500 mt-1">Atur proyek PjBL mikrokontroler Arduino Uno, tentukan target kelas, dan pantau pengumpulan tugas siswa.</p>
        </div>
        <div class="flex gap-2">
          <button id="btn-tambah-proyek" class="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 py-2 rounded-xl text-sm shadow transition">
            + Tambah Proyek
          </button>
          <button id="btn-refresh-proyek" class="inline-flex items-center gap-1.5 border border-white/20 bg-white/10 hover:bg-white/20 text-slate-100 px-4 py-2 rounded-xl text-sm backdrop-blur transition">
            ${lucideIcon("refresh-cw", "w-4 h-4")} Refresh
          </button>
        </div>
      </div>

      <!-- STATISTIK PROYEK GURU -->
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-6 mb-8">
        <div class="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
          <p class="text-xs font-bold text-gray-400 uppercase tracking-wider">Total Proyek</p>
          <p class="text-3xl font-bold text-blue-600 mt-1">${totalProyek}</p>
          <p class="text-xs text-gray-500 mt-1">Proyek dibuat oleh Anda</p>
        </div>
        <div class="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
          <p class="text-xs font-bold text-gray-400 uppercase tracking-wider">Proyek Aktif</p>
          <p class="text-3xl font-bold text-emerald-600 mt-1">${proyekAktif}</p>
          <p class="text-xs text-gray-500 mt-1">Sedang berlangsung</p>
        </div>
        <div class="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
          <p class="text-xs font-bold text-gray-400 uppercase tracking-wider">Tugas Dikumpulkan</p>
          <p class="text-3xl font-bold text-indigo-600 mt-1">${totalSubmissions}</p>
          <p class="text-xs text-gray-500 mt-1">Submission dari seluruh siswa</p>
        </div>
      </div>

      <div id="proyek-message" class="hidden"></div>

      <!-- FORM TAMBAH / UBAH PROYEK -->
      <div id="proyekFormArea" class="hidden bg-white rounded-2xl shadow-lg border border-blue-100 p-6 mb-8 max-w-4xl transition">
        <h2 id="proyekFormTitle" class="text-xl font-bold text-gray-800 mb-4 pb-2 border-b">Tambah Proyek Baru</h2>
        <form id="proyekForm" class="space-y-4 text-sm">
          <input type="hidden" id="proyek-id">

          <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div class="md:col-span-2">
              <label class="block text-xs font-bold text-gray-600 mb-1">Judul Proyek / Tugas <span class="text-red-500">*</span></label>
              <input type="text" id="proyek-judul" required placeholder="Contoh: Smart Home Controller dengan Arduino Uno" class="field">
            </div>
            <div>
              <label class="block text-xs font-bold text-gray-600 mb-1">Batas Waktu Pengumpulan <span class="text-red-500">*</span></label>
              <input type="date" id="proyek-batas" required class="field bg-white">
            </div>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label class="block text-xs font-bold text-gray-600 mb-1">Target Kelas Tertentu <span class="text-blue-600 font-normal">(Proyek hanya terlihat di kelas ini)</span></label>
              <select id="proyek-kelas" class="field bg-white">
                <option value="">Semua Kelas</option>
                ${classesData.map((c) => `<option value="${c.id}">${escapeHTML(c.nama)} (${escapeHTML(c.kelompok)})</option>`).join("")}
              </select>
            </div>
            <div>
              <label class="block text-xs font-bold text-gray-600 mb-1">Status Proyek <span class="text-red-500">*</span></label>
              <select id="proyek-status" required class="field bg-white">
                <option value="aktif">Aktif (Dapat dikerjakan siswa)</option>
                <option value="arsip">Arsip (Selesai / Ditutup)</option>
              </select>
            </div>
          </div>

          <div>
            <label class="block text-xs font-bold text-gray-600 mb-1">Deskripsi Proyek & Kebutuhan Alat <span class="text-red-500">*</span></label>
            <textarea id="proyek-deskripsi" rows="5" required placeholder="Tuliskan tujuan proyek, instruksi pengerjaan, daftar alat/komponen yang dibutuhkan, serta format laporan yang wajib dikumpulkan..." class="field"></textarea>
          </div>

          <div class="flex gap-2 pt-2">
            <button type="submit" id="btn-simpan-proyek" class="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-6 py-2 rounded-xl transition">
              Simpan Proyek
            </button>
            <button type="button" id="btn-batal-proyek" class="border border-gray-300 hover:bg-gray-100 text-gray-700 px-6 py-2 rounded-xl transition">
              Batal
            </button>
          </div>
        </form>
      </div>

      <!-- TABEL DATA PROYEK GURU -->
      <div class="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead class="bg-gray-50 text-left text-gray-600 border-b">
              <tr>
                <th class="p-4">Judul Proyek</th>
                <th class="p-4">Target Kelas</th>
                <th class="p-4">Batas Waktu</th>
                <th class="p-4 text-center">Status</th>
                <th class="p-4 text-center">Submission</th>
                <th class="p-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody id="proyekTableBody" class="divide-y divide-gray-100"></tbody>
          </table>
        </div>
      </div>

      <!-- MODAL PRATINJAU PROYEK GURU -->
      <div id="proyekPreviewModal" class="hidden fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
        <div class="bg-white rounded-2xl max-w-3xl w-full max-h-[85vh] overflow-y-auto p-6 shadow-2xl">
          <div class="flex justify-between items-start pb-3 border-b">
            <div>
              <div class="flex items-center gap-2 mb-1">
                <span id="previewProyekKelas" class="text-xs font-bold px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-700"></span>
                <span id="previewProyekStatus" class="text-xs font-bold px-2.5 py-0.5 rounded-full"></span>
              </div>
              <h2 id="previewProyekJudul" class="text-xl font-bold text-gray-800"></h2>
              <p id="previewProyekBatas" class="text-xs text-gray-500 mt-1"></p>
            </div>
            <button id="btnCloseProyekPreview" class="text-gray-400 hover:text-gray-600 text-2xl font-bold leading-none">&times;</button>
          </div>
          <div class="mt-4 space-y-4">
            <div>
              <h4 class="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Deskripsi & Panduan Proyek</h4>
              <div id="previewProyekDeskripsi" class="text-gray-700 whitespace-pre-wrap bg-gray-50 p-4 rounded-xl text-sm leading-relaxed"></div>
            </div>
            <div>
              <h4 class="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Daftar Pengumpulan Siswa</h4>
              <div id="previewProyekSubmissions" class="overflow-x-auto border rounded-xl"></div>
            </div>
          </div>
          <div class="mt-6 flex justify-end">
            <button id="btnDoneProyekPreview" class="px-5 py-2 bg-gray-200 hover:bg-gray-300 text-gray-800 rounded-lg text-sm font-semibold transition">Tutup</button>
          </div>
        </div>
      </div>
    `;

    renderTable();
    initEvents();
  }

  function renderTable() {
    const tbody = document.getElementById("proyekTableBody");
    if (!tbody) return;

    if (!projectsData.length) {
      tbody.innerHTML = `
        <tr>
          <td colspan="6" class="p-8 text-center text-gray-400">
            Belum ada proyek pembelajaran yang dibuat. Klik <b>+ Tambah Proyek</b> untuk menugaskan proyek ke kelas Anda.
          </td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = projectsData
      .map((p) => {
        const expired = isExpired(p.batas);
        const isAktif = p.status === "aktif";
        return `
        <tr class="hover:bg-gray-50 transition">
          <td class="p-4 max-w-xs">
            <div class="font-semibold text-gray-800 text-sm">${escapeHTML(p.judul)}</div>
            <div class="text-xs text-gray-400 line-clamp-1 mt-0.5">${escapeHTML(p.deskripsi)}</div>
          </td>
          <td class="p-4">
            <span class="inline-block px-2.5 py-1 rounded-full text-xs font-medium ${p.class_id ? "bg-blue-50 text-blue-700 border border-blue-100" : "bg-gray-100 text-gray-700"}">
              ${escapeHTML(p.nama_kelas ? `${p.nama_kelas} (${p.kelompok_kelas || "-"})` : "Semua Kelas")}
            </span>
          </td>
          <td class="p-4 text-xs whitespace-nowrap">
            <div class="font-medium text-gray-700">${formatTanggal(p.batas)}</div>
            ${expired && isAktif ? '<span class="text-[11px] text-red-500 font-bold">Lewat batas waktu</span>' : ""}
          </td>
          <td class="p-4 text-center whitespace-nowrap">
            <span class="inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold ${isAktif ? "bg-emerald-100 text-emerald-800" : "bg-gray-100 text-gray-600"}">
              ${isAktif ? "Aktif" : "Arsip"}
            </span>
          </td>
          <td class="p-4 text-center whitespace-nowrap">
            <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700">
              📥 ${p.total_submissions || 0} tugas
            </span>
          </td>
          <td class="p-4 text-right whitespace-nowrap">
            <button type="button" data-preview="${p.id}" class="text-gray-600 hover:text-gray-900 mr-3 text-xs font-semibold underline">
              Lihat
            </button>
            <button type="button" data-edit="${p.id}" class="text-blue-600 hover:text-blue-800 mr-3 text-xs font-semibold">
              Ubah
            </button>
            <button type="button" data-delete="${p.id}" class="text-red-600 hover:text-red-800 text-xs font-semibold">
              Hapus
            </button>
          </td>
        </tr>
      `;
      })
      .join("");
  }

  function openForm(project = null) {
    const area = document.getElementById("proyekFormArea");
    const form = document.getElementById("proyekForm");
    form.reset();

    document.getElementById("proyek-id").value = project?.id || "";
    document.getElementById("proyek-judul").value = project?.judul || "";
    document.getElementById("proyek-batas").value = project?.batas || "";
    document.getElementById("proyek-kelas").value = project?.class_id || "";
    document.getElementById("proyek-status").value = project?.status || "aktif";
    document.getElementById("proyek-deskripsi").value =
      project?.deskripsi || "";

    document.getElementById("proyekFormTitle").textContent = project
      ? "Ubah Proyek Pembelajaran"
      : "Tambah Proyek Baru";

    area.classList.remove("hidden");
    area.scrollIntoView({ behavior: "smooth" });
  }

  function closeForm() {
    const area = document.getElementById("proyekFormArea");
    if (area) area.classList.add("hidden");
  }

  async function openPreview(id) {
    try {
      const res = await request(`${API}/${id}`);
      const p = res.data;
      if (!p) return;

      document.getElementById("previewProyekJudul").textContent = p.judul;
      document.getElementById("previewProyekKelas").textContent = p.nama_kelas
        ? `Target: Kelas ${p.nama_kelas} (${p.kelompok_kelas || "-"})`
        : "Target: Semua Kelas";

      const stBadge = document.getElementById("previewProyekStatus");
      stBadge.textContent =
        p.status === "aktif" ? "Status: Aktif" : "Status: Arsip";
      stBadge.className =
        p.status === "aktif"
          ? "text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800"
          : "text-xs font-bold px-2.5 py-0.5 rounded-full bg-gray-100 text-gray-700";

      document.getElementById("previewProyekBatas").textContent =
        `Batas waktu pengumpulan: ${formatTanggal(p.batas)}`;
      document.getElementById("previewProyekDeskripsi").textContent =
        p.deskripsi || "-";

      const subCont = document.getElementById("previewProyekSubmissions");
      const subs = p.submissions || [];
      if (!subs.length) {
        subCont.innerHTML = `
          <div class="p-6 text-center text-xs text-gray-400 bg-white">
            Belum ada siswa yang mengumpulkan tugas untuk proyek ini.
          </div>
        `;
      } else {
        subCont.innerHTML = `
          <div class="overflow-x-auto">
          <table class="w-full text-xs text-left bg-white">
            <thead class="bg-gray-50 text-gray-600 border-b">
              <tr>
                <th class="p-3">Nama Siswa</th>
                <th class="p-3">NIS</th>
                <th class="p-3">Waktu Kirim</th>
                <th class="p-3">File / Video</th>
                <th class="p-3">Status / Skor</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              ${subs
                .map(
                  (s) => `
                <tr class="hover:bg-gray-50">
                  <td class="p-3 font-semibold text-gray-800">${escapeHTML(s.nama_siswa)}</td>
                  <td class="p-3 text-gray-500">${escapeHTML(s.nis || "-")}</td>
                  <td class="p-3 text-gray-500">${new Date(s.submitted_at).toLocaleString("id-ID")}</td>
                  <td class="p-3">
                    <div class="flex flex-col gap-1">
                      ${s.file_laporan ? `<a href="${s.file_laporan}" target="_blank" class="text-blue-600 hover:underline">📄 Buka Laporan</a>` : "-"}
                      ${s.tautan_video ? `<a href="${s.tautan_video}" target="_blank" class="text-red-600 hover:underline">🎬 Video Demo</a>` : ""}
                    </div>
                  </td>
                  <td class="p-3">
                    <span class="inline-block px-2 py-0.5 rounded font-semibold ${s.status === "dinilai" ? "bg-green-100 text-green-800" : "bg-yellow-100 text-yellow-800"}">
                      ${s.status === "dinilai" ? `Nilai: ${s.nilai}` : "Menunggu Penilaian"}
                    </span>
                  </td>
                </tr>
              `,
                )
                .join("")}
            </tbody>
          </table>
          </div>
        `;
      }

      document.getElementById("proyekPreviewModal").classList.remove("hidden");
    } catch (err) {
      showMessage("Gagal membuka detail proyek: " + err.message);
    }
  }

  function initEvents() {
    document.getElementById("btn-tambah-proyek").onclick = () => openForm();
    document.getElementById("btn-batal-proyek").onclick = closeForm;
    document.getElementById("btn-refresh-proyek").onclick = async () => {
      try {
        await loadData();
        renderTable();
        showMessage("Data proyek berhasil diperbarui.", "success");
      } catch (err) {
        showMessage("Refresh gagal: " + err.message);
      }
    };

    const modal = document.getElementById("proyekPreviewModal");
    document.getElementById("btnCloseProyekPreview").onclick = () =>
      modal.classList.add("hidden");
    document.getElementById("btnDoneProyekPreview").onclick = () =>
      modal.classList.add("hidden");

    document.getElementById("proyekForm").onsubmit = async (e) => {
      e.preventDefault();
      const id = document.getElementById("proyek-id").value;
      const payload = {
        judul: document.getElementById("proyek-judul").value.trim(),
        batas: document.getElementById("proyek-batas").value,
        class_id: document.getElementById("proyek-kelas").value
          ? Number(document.getElementById("proyek-kelas").value)
          : null,
        status: document.getElementById("proyek-status").value,
        deskripsi: document.getElementById("proyek-deskripsi").value.trim(),
      };

      const btn = document.getElementById("btn-simpan-proyek");
      const originalText = btn.textContent;
      btn.disabled = true;
      btn.textContent = "Menyimpan...";

      try {
        if (id) {
          await request(`${API}/${id}`, {
            method: "PUT",
            body: JSON.stringify(payload),
          });
          showMessage("Proyek berhasil diperbarui.", "success");
        } else {
          await request(API, {
            method: "POST",
            body: JSON.stringify(payload),
          });
          showMessage("Proyek baru berhasil ditugaskan ke kelas.", "success");
        }

        closeForm();
        await loadData();
        renderPage();
      } catch (err) {
        showMessage(err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = originalText;
      }
    };

    const tbody = document.getElementById("proyekTableBody");
    tbody.onclick = async (e) => {
      const prevBtn = e.target.closest("[data-preview]");
      const editBtn = e.target.closest("[data-edit]");
      const delBtn = e.target.closest("[data-delete]");

      if (prevBtn) {
        openPreview(prevBtn.dataset.preview);
        return;
      }

      if (editBtn) {
        const id = Number(editBtn.dataset.edit);
        const p = projectsData.find((item) => item.id === id);
        if (p) openForm(p);
        return;
      }

      if (delBtn) {
        const id = Number(delBtn.dataset.delete);
        const p = projectsData.find((item) => item.id === id);
        if (!p) return;

        if (
          confirm(
            `Hapus proyek "${p.judul}"?\n\nPerhatian: Seluruh submission tugas siswa pada proyek ini juga akan terhapus.`,
          )
        ) {
          try {
            await request(`${API}/${id}`, { method: "DELETE" });
            showMessage(`Proyek "${p.judul}" berhasil dihapus.`, "success");
            await loadData();
            renderPage();
          } catch (err) {
            showMessage(err.message);
          }
        }
      }
    };
  }

  try {
    container.innerHTML =
      "<p class='text-gray-500'>Memuat data proyek pembelajaran...</p>";
    await loadData();
    renderPage();
  } catch (error) {
    container.innerHTML = `
      <div class="bg-red-50 border border-red-200 text-red-700 rounded-xl p-6 max-w-2xl">
        <h3 class="font-bold">Gagal memuat halaman proyek</h3>
        <p class="text-sm mt-1">${escapeHTML(error.message)}</p>
      </div>
    `;
  }
}

//
// 6. INTEGRASI MONITORING PROYEK ADMIN
//
async function initProyekAdminPage() {
  const container = document.getElementById("crud");
  if (!container) return;

  const API = apiUrl("/api/projects");
  const token = sessionStorage.getItem("token");

  if (!token) {
    window.location.href = "../index.html";
    return;
  }

  let allProjects = [];

  function escapeHTML(str) {
    return String(str ?? "").replace(
      /[&<>"']/g,
      (char) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#039;",
        })[char],
    );
  }

  function formatTanggal(tglStr) {
    if (!tglStr) return "-";
    const parts = String(tglStr).slice(0, 10).split("-");
    if (parts.length < 3) return tglStr;
    const [y, m, d] = parts;
    const bulan = [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "Mei",
      "Jun",
      "Jul",
      "Agu",
      "Sep",
      "Okt",
      "Nov",
      "Des",
    ];
    const bIdx = parseInt(m, 10) - 1;
    return `${parseInt(d, 10)} ${bulan[bIdx] || m} ${y}`;
  }

  async function request(url, options = {}) {
    const isFormData = options.body instanceof FormData;
    const headers = {
      Authorization: `Bearer ${token}`,
      ...(options.headers || {}),
    };
    if (!isFormData && !headers["Content-Type"]) {
      headers["Content-Type"] = "application/json";
    }

    const res = await fetch(url, {
      ...options,
      headers,
    });

    if (res.status === 401 || res.status === 403) {
      alert("Sesi login berakhir atau akses ditolak.");
      sessionStorage.clear();
      window.location.href = "../index.html";
      throw new Error("Akses ditolak.");
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || "Gagal memuat data proyek.");
    return data;
  }

  async function loadData() {
    const res = await request(API);
    allProjects = res.data || [];
  }

  function renderPage() {
    const totalProjects = allProjects.length;
    const proyekAktif = allProjects.filter((p) => p.status === "aktif").length;
    const guruSet = new Set(
      allProjects.map((p) => p.nama_guru).filter(Boolean),
    );
    const kelasSet = new Set(
      allProjects.map((p) => p.nama_kelas).filter(Boolean),
    );

    container.innerHTML = `
      <div class="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
        <div>
          <h1 class="text-3xl font-bold text-gray-800">Monitoring Proyek Pembelajaran</h1>
          <p class="text-gray-500 mt-1">Pantau seluruh proyek PjBL mikrokontroler Arduino Uno yang ditugaskan oleh Guru Wali ke setiap kelas.</p>
        </div>
        <button id="btn-refresh-admin-proyek" class="border border-gray-300 hover:bg-gray-50 text-gray-700 px-4 py-2 rounded-xl text-sm transition">
          🔄 Refresh
        </button>
      </div>

      <!-- STATISTIK MONITORING PROYEK -->
      <div class="grid grid-cols-1 sm:grid-cols-4 gap-6 mb-8">
        <div class="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
          <p class="text-xs font-bold text-gray-400 uppercase tracking-wider">Total Proyek</p>
          <p class="text-3xl font-bold text-blue-600 mt-1">${totalProjects}</p>
          <p class="text-xs text-gray-500 mt-1">Proyek terdaftar</p>
        </div>
        <div class="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
          <p class="text-xs font-bold text-gray-400 uppercase tracking-wider">Proyek Aktif</p>
          <p class="text-3xl font-bold text-emerald-600 mt-1">${proyekAktif}</p>
          <p class="text-xs text-gray-500 mt-1">Sedang dikerjakan</p>
        </div>
        <div class="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
          <p class="text-xs font-bold text-gray-400 uppercase tracking-wider">Guru Wali</p>
          <p class="text-3xl font-bold text-indigo-600 mt-1">${guruSet.size}</p>
          <p class="text-xs text-gray-500 mt-1">Pemberi penugasan</p>
        </div>
        <div class="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
          <p class="text-xs font-bold text-gray-400 uppercase tracking-wider">Kelas Terdistribusi</p>
          <p class="text-3xl font-bold text-amber-600 mt-1">${kelasSet.size || "Semua"}</p>
          <p class="text-xs text-gray-500 mt-1">Target kelas</p>
        </div>
      </div>

      <!-- PENCARIAN & FILTER -->
      <div class="mb-4">
        <input type="text" id="adminSearchProyek" placeholder="Cari proyek berdasarkan judul, guru, atau kelas..."
               class="field max-w-md bg-white">
      </div>

      <!-- TABEL MONITORING -->
      <div class="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead class="bg-gray-50 text-left text-gray-600 border-b">
              <tr>
                <th class="p-4">Judul Proyek</th>
                <th class="p-4">Guru Pembuat</th>
                <th class="p-4">Target Kelas</th>
                <th class="p-4">Batas Waktu</th>
                <th class="p-4 text-center">Status</th>
                <th class="p-4 text-center">Submissions</th>
                <th class="p-4 text-right">Detail</th>
              </tr>
            </thead>
            <tbody id="adminProyekTableBody" class="divide-y divide-gray-100"></tbody>
          </table>
        </div>
      </div>

      <!-- MODAL DETAIL ADMIN -->
      <div id="adminProyekModal" class="hidden fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
        <div class="bg-white rounded-2xl max-w-3xl w-full max-h-[85vh] overflow-y-auto p-6 shadow-2xl">
          <div class="flex justify-between items-start pb-3 border-b">
            <div>
              <span id="adminModalTarget" class="text-xs font-bold px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-700"></span>
              <h2 id="adminModalJudul" class="text-xl font-bold text-gray-800 mt-2"></h2>
              <p id="adminModalGuru" class="text-xs text-gray-500 mt-1"></p>
            </div>
            <button id="btnAdminCloseModal" class="text-gray-400 hover:text-gray-600 text-2xl font-bold leading-none">&times;</button>
          </div>
          <div class="mt-4 space-y-4">
            <div>
              <h4 class="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Deskripsi & Panduan Proyek</h4>
              <div id="adminModalDeskripsi" class="text-gray-700 whitespace-pre-wrap bg-gray-50 p-4 rounded-xl text-sm leading-relaxed"></div>
            </div>
            <div>
              <h4 class="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Daftar Pengumpulan Siswa</h4>
              <div id="adminModalSubmissions" class="overflow-x-auto border rounded-xl"></div>
            </div>
          </div>
          <div class="mt-6 flex justify-end">
            <button id="btnAdminDoneModal" class="px-5 py-2 bg-gray-200 hover:bg-gray-300 text-gray-800 rounded-lg text-sm font-semibold transition">Tutup</button>
          </div>
        </div>
      </div>
    `;

    renderTable(allProjects);
    initEvents();
  }

  function renderTable(list) {
    const tbody = document.getElementById("adminProyekTableBody");
    if (!tbody) return;

    if (!list.length) {
      tbody.innerHTML = `
        <tr>
          <td colspan="7" class="p-8 text-center text-gray-400">
            Tidak ada proyek yang sesuai dengan kriteria pencarian.
          </td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = list
      .map(
        (p) => `
      <tr class="hover:bg-gray-50 transition">
        <td class="p-4 max-w-xs">
          <div class="font-semibold text-gray-800">${escapeHTML(p.judul)}</div>
          <div class="text-xs text-gray-400 line-clamp-1 mt-0.5">${escapeHTML(p.deskripsi)}</div>
        </td>
        <td class="p-4 text-xs font-medium text-gray-700">
          ${escapeHTML(p.nama_guru || "Admin")}
        </td>
        <td class="p-4 text-xs">
          <span class="inline-block px-2.5 py-1 rounded-full text-xs font-medium ${p.class_id ? "bg-blue-50 text-blue-700" : "bg-gray-100 text-gray-700"}">
            ${escapeHTML(p.nama_kelas ? `${p.nama_kelas} (${p.kelompok_kelas || "-"})` : "Semua Kelas")}
          </span>
        </td>
        <td class="p-4 text-xs text-gray-700 whitespace-nowrap">
          ${formatTanggal(p.batas)}
        </td>
        <td class="p-4 text-center whitespace-nowrap">
          <span class="inline-block px-2 py-0.5 rounded text-xs font-semibold ${p.status === "aktif" ? "bg-green-100 text-green-800" : "bg-gray-100 text-gray-600"}">
            ${p.status === "aktif" ? "Aktif" : "Arsip"}
          </span>
        </td>
        <td class="p-4 text-center whitespace-nowrap">
          <span class="inline-block px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700">
            📥 ${p.total_submissions || 0}
          </span>
        </td>
        <td class="p-4 text-right whitespace-nowrap">
          <button type="button" data-admin-preview="${p.id}" class="text-blue-600 hover:text-blue-800 mr-3 text-xs font-semibold">
            Lihat Detail
          </button>
          <button type="button" data-admin-delete="${p.id}" class="text-red-600 hover:text-red-800 text-xs font-semibold">
            Hapus
          </button>
        </td>
      </tr>
    `,
      )
      .join("");
  }

  function initEvents() {
    const searchInput = document.getElementById("adminSearchProyek");
    searchInput.oninput = () => {
      const q = searchInput.value.toLowerCase().trim();
      const filtered = allProjects.filter(
        (p) =>
          (p.judul || "").toLowerCase().includes(q) ||
          (p.nama_guru || "").toLowerCase().includes(q) ||
          (p.nama_kelas || "").toLowerCase().includes(q) ||
          (p.deskripsi || "").toLowerCase().includes(q),
      );
      renderTable(filtered);
    };

    document.getElementById("btn-refresh-admin-proyek").onclick = async () => {
      try {
        await loadData();
        renderTable(allProjects);
        alert("Data proyek berhasil diperbarui.");
      } catch (err) {
        alert("Gagal refresh: " + err.message);
      }
    };

    const modal = document.getElementById("adminProyekModal");
    document.getElementById("btnAdminCloseModal").onclick = () =>
      modal.classList.add("hidden");
    document.getElementById("btnAdminDoneModal").onclick = () =>
      modal.classList.add("hidden");

    const tbody = document.getElementById("adminProyekTableBody");
    tbody.onclick = async (e) => {
      const prevBtn = e.target.closest("[data-admin-preview]");
      const delBtn = e.target.closest("[data-admin-delete]");

      if (prevBtn) {
        const id = Number(prevBtn.dataset.adminPreview);
        try {
          const res = await request(`${API}/${id}`);
          const p = res.data;
          if (!p) return;

          document.getElementById("adminModalJudul").textContent = p.judul;
          document.getElementById("adminModalTarget").textContent = p.nama_kelas
            ? `Target: Kelas ${p.nama_kelas} (${p.kelompok_kelas || "-"})`
            : "Target: Semua Kelas";
          document.getElementById("adminModalGuru").textContent =
            `Guru Pembuat: ${p.nama_guru || "Admin"} • Batas: ${formatTanggal(p.batas)}`;
          document.getElementById("adminModalDeskripsi").textContent =
            p.deskripsi || "-";

          const subCont = document.getElementById("adminModalSubmissions");
          const subs = p.submissions || [];
          if (!subs.length) {
            subCont.innerHTML = `<div class="p-6 text-center text-xs text-gray-400 bg-white">Belum ada submission siswa.</div>`;
          } else {
            subCont.innerHTML = `
              <div class="overflow-x-auto">
              <table class="w-full text-xs text-left bg-white">
                <thead class="bg-gray-50 text-gray-600 border-b">
                  <tr>
                    <th class="p-3">Nama Siswa</th>
                    <th class="p-3">NIS</th>
                    <th class="p-3">Waktu Kirim</th>
                    <th class="p-3">File / Video</th>
                    <th class="p-3">Status</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-gray-100">
                  ${subs
                    .map(
                      (s) => `
                    <tr class="hover:bg-gray-50">
                      <td class="p-3 font-semibold text-gray-800">${escapeHTML(s.nama_siswa)}</td>
                      <td class="p-3 text-gray-500">${escapeHTML(s.nis || "-")}</td>
                      <td class="p-3 text-gray-500">${new Date(s.submitted_at).toLocaleString("id-ID")}</td>
                      <td class="p-3">
                        <div class="flex flex-col gap-1">
                          ${s.file_laporan ? `<a href="${s.file_laporan}" target="_blank" class="text-blue-600 hover:underline">📄 Laporan</a>` : "-"}
                          ${s.tautan_video ? `<a href="${s.tautan_video}" target="_blank" class="text-red-600 hover:underline">🎬 Video</a>` : ""}
                        </div>
                      </td>
                      <td class="p-3">
                        <span class="inline-block px-2 py-0.5 rounded font-semibold ${s.status === "dinilai" ? "bg-green-100 text-green-800" : "bg-yellow-100 text-yellow-800"}">
                          ${s.status === "dinilai" ? `Nilai: ${s.nilai}` : "Menunggu Penilaian"}
                        </span>
                      </td>
                    </tr>
                  `,
                    )
                    .join("")}
                </tbody>
              </table>
              </div>
            `;
          }

          modal.classList.remove("hidden");
        } catch (err) {
          alert("Gagal memuat detail: " + err.message);
        }
        return;
      }

      if (delBtn) {
        const id = Number(delBtn.dataset.adminDelete);
        const p = allProjects.find((item) => item.id === id);
        if (!p) return;

        if (
          confirm(
            `Hapus proyek "${p.judul}"?\n\nPerhatian: Seluruh submission tugas siswa pada proyek ini akan ikut terhapus.`,
          )
        ) {
          try {
            await request(`${API}/${id}`, { method: "DELETE" });
            alert(`Proyek "${p.judul}" berhasil dihapus.`);
            await loadData();
            renderTable(allProjects);
          } catch (err) {
            alert(err.message);
          }
        }
      }
    };
  }

  try {
    container.innerHTML =
      "<p class='text-gray-500'>Memuat data monitoring proyek...</p>";
    await loadData();
    renderPage();
  } catch (error) {
    container.innerHTML = `
      <div class="bg-red-50 border border-red-200 text-red-700 rounded-xl p-6 max-w-2xl">
        <h3 class="font-bold">Gagal memuat data monitoring proyek</h3>
        <p class="text-sm mt-1">${escapeHTML(error.message)}</p>
      </div>
    `;
  }
}

//
// 7. INTEGRASI HALAMAN PROYEK SISWA
//
async function initProyekSiswaPage() {
  const container = document.getElementById("proyek-container");
  if (!container) return;

  const ctx = getSelectedCourseContext();
  const selectedMapel = ctx.mapel;
  const API = apiUrl(`/api/projects${ctx.apiQueryString}`);
  const token = sessionStorage.getItem("token");

  if (!token) {
    window.location.href = "../index.html";
    return;
  }

  function escapeHTML(str) {
    return String(str ?? "").replace(
      /[&<>"']/g,
      (char) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#039;",
        })[char],
    );
  }

  function formatTanggal(tglStr) {
    if (!tglStr) return "-";
    const parts = String(tglStr).slice(0, 10).split("-");
    if (parts.length < 3) return tglStr;
    const [y, m, d] = parts;
    const bulan = [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "Mei",
      "Jun",
      "Jul",
      "Agu",
      "Sep",
      "Okt",
      "Nov",
      "Des",
    ];
    const bIdx = parseInt(m, 10) - 1;
    return `${parseInt(d, 10)} ${bulan[bIdx] || m} ${y}`;
  }

  function isExpired(tglStr) {
    if (!tglStr) return false;
    const deadline = new Date(tglStr.slice(0, 10) + "T23:59:59");
    return deadline < new Date();
  }

  try {
    container.innerHTML =
      "<p class='text-gray-500'>Memuat daftar proyek pembelajaran untuk kelas Anda...</p>";

    const res = await fetch(API, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    const result = await res.json().catch(() => ({}));

    if (!res.ok) {
      throw new Error(result.message || "Gagal memuat proyek pembelajaran.");
    }

    const list = result.data || [];
    const studentClass = result.kelas || {};
    const activeMapelLabel = result.active_mapel || selectedMapel || "";
    const activeGuruLabel = (list[0] && list[0].nama_guru) || ctx.guruNama || "";

    if (!list.length) {
      container.innerHTML = `
        <div class="mb-6 flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 class="text-3xl font-bold text-gray-800">Proyek Pembelajaran${activeMapelLabel ? ` — ${escapeHTML(activeMapelLabel)}` : ""}</h1>
            <p class="text-gray-500 mt-1">Kerjakan proyek pembelajaran dan kumpulkan hasilnya sebelum batas waktu.</p>
          </div>
          <a href="dashboard.html" class="text-xs font-semibold text-blue-600 hover:underline mt-2">← Ganti Mapel / Guru</a>
        </div>
        <div class="bg-white rounded-2xl p-8 border text-center max-w-2xl shadow-sm">
          <div class="text-4xl mb-3">📋</div>
          <h3 class="font-bold text-gray-800 text-lg">Belum Ada Proyek Ditugaskan</h3>
          <p class="text-sm text-gray-500 mt-1">
            Guru pengampu${activeGuruLabel ? ` <b>${escapeHTML(activeGuruLabel)}</b>` : ""}${activeMapelLabel ? ` (${escapeHTML(activeMapelLabel)})` : ""} belum menugaskan proyek pembelajaran untuk kelas ${escapeHTML(studentClass.nama_kelas || studentClass.nama || "Anda")}.
          </p>
        </div>
      `;
      return;
    }

    container.innerHTML = `
      <div class="mb-6">
        <div class="flex items-center justify-between gap-2 mb-2 flex-wrap">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="text-xs font-bold px-3 py-1 rounded-full bg-emerald-100 text-emerald-800">
              Kelas ${escapeHTML(studentClass.nama_kelas || studentClass.nama || "Siswa")} (${escapeHTML(studentClass.kelompok || "PjBL")})
            </span>
            ${activeMapelLabel ? `<span class="text-xs font-bold px-3 py-1 rounded-full bg-indigo-100 text-indigo-800">${escapeHTML(activeMapelLabel)}</span>` : ""}
            ${activeGuruLabel ? `<span class="text-xs font-bold px-3 py-1 rounded-full bg-amber-100 text-amber-800">Guru: ${escapeHTML(activeGuruLabel)}</span>` : ""}
            <span class="text-xs font-bold px-3 py-1 rounded-full bg-blue-100 text-blue-800">
              Project-Based Learning
            </span>
          </div>
          <a href="dashboard.html" class="text-xs font-semibold text-blue-600 hover:underline">← Ganti Mapel / Guru</a>
        </div>
        <h1 class="text-3xl font-bold text-gray-800">Proyek Pembelajaran${activeMapelLabel ? ` — ${escapeHTML(activeMapelLabel)}` : ""}</h1>
        <p class="text-gray-500 mt-1">Kerjakan proyek pembelajaran dan kumpulkan hasilnya sebelum batas waktu pengumpulan.</p>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-5xl">
        ${list
          .map((p) => {
            const expired = isExpired(p.batas);
            let badgeStatus = "";
            let topBarColor = "bg-yellow-400";

            if (p.submission_status === "dinilai") {
              badgeStatus = `<span class="bg-emerald-100 text-emerald-800 text-xs font-bold px-2.5 py-1 rounded">Sudah Dinilai · Nilai: ${p.nilai}</span>`;
              topBarColor = "bg-emerald-500";
            } else if (p.submission_status === "menunggu_penilaian") {
              badgeStatus = `<span class="bg-blue-100 text-blue-800 text-xs font-bold px-2.5 py-1 rounded">Menunggu Penilaian</span>`;
              topBarColor = "bg-blue-500";
            } else if (p.submission_status === "revisi") {
              badgeStatus = `<span class="bg-amber-100 text-amber-800 text-xs font-bold px-2.5 py-1 rounded">Perlu Revisi</span>`;
              topBarColor = "bg-amber-500";
            } else {
              badgeStatus = `<span class="bg-yellow-100 text-yellow-800 text-xs font-bold px-2.5 py-1 rounded">Belum Dikumpulkan</span>`;
              topBarColor = "bg-blue-600";
            }

            return `
            <a href="detail-proyek.html?id=${p.id}${ctx.linkSuffix}"
               class="bg-white rounded-2xl shadow-sm hover:shadow-xl transition-all border border-gray-100 overflow-hidden flex flex-col justify-between group">
              <div>
                <div class="h-2.5 ${topBarColor}"></div>
                <div class="p-6">
                  <div class="flex justify-between items-start gap-2 mb-3">
                    ${badgeStatus}
                    <span class="text-[11px] font-medium text-gray-400">
                      ${p.nama_guru ? `Guru: ${escapeHTML(p.nama_guru)}` : ""}
                    </span>
                  </div>
                  <h3 class="font-bold text-lg text-gray-800 group-hover:text-blue-600 transition">
                    ${escapeHTML(p.judul)}
                  </h3>
                  <p class="text-sm text-gray-500 my-2.5 line-clamp-3 leading-relaxed">
                    ${escapeHTML(p.deskripsi)}
                  </p>
                </div>
              </div>
              <div class="p-6 pt-0 border-t border-gray-50 mt-2 flex justify-between items-center text-xs">
                <div>
                  <span class="text-gray-400">Batas waktu:</span>
                  <span class="font-semibold ${expired ? "text-red-600" : "text-gray-700"}">
                    ${formatTanggal(p.batas)}
                  </span>
                  ${expired ? '<span class="text-red-500 font-bold block text-[10px]">Lewat deadline</span>' : ""}
                </div>
                <span class="text-blue-600 font-bold group-hover:translate-x-1 transition flex items-center gap-1">
                  Buka Proyek →
                </span>
              </div>
            </a>
          `;
          })
          .join("")}
      </div>
    `;
  } catch (error) {
    container.innerHTML = `
      <div class="bg-red-50 border border-red-200 text-red-700 rounded-xl p-6 max-w-2xl">
        <h3 class="font-bold">Gagal mengambil daftar proyek</h3>
        <p class="text-sm mt-1">${escapeHTML(error.message)}</p>
      </div>
    `;
  }
}

//
// 8. INTEGRASI HALAMAN DETAIL PROYEK SISWA
//
async function initDetailProyekSiswaPage() {
  const container = document.getElementById("detail-proyek-container");
  if (!container) return;

  const ctx = getSelectedCourseContext();
  const API = apiUrl("/api/projects");
  const LIST_API = apiUrl(`/api/projects${ctx.apiQueryString}`);
  const token = sessionStorage.getItem("token");

  if (!token) {
    window.location.href = "../index.html";
    return;
  }

  function escapeHTML(str) {
    return String(str ?? "").replace(
      /[&<>"']/g,
      (char) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#039;",
        })[char],
    );
  }

  function formatTanggal(tglStr) {
    if (!tglStr) return "-";
    const parts = String(tglStr).slice(0, 10).split("-");
    if (parts.length < 3) return tglStr;
    const [y, m, d] = parts;
    const bulan = [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "Mei",
      "Jun",
      "Jul",
      "Agu",
      "Sep",
      "Okt",
      "Nov",
      "Des",
    ];
    const bIdx = parseInt(m, 10) - 1;
    return `${parseInt(d, 10)} ${bulan[bIdx] || m} ${y}`;
  }

  const urlParams = new URLSearchParams(window.location.search);
  let projectId = urlParams.get("id");

  try {
    container.innerHTML =
      "<p class='text-gray-500'>Memuat detail proyek pembelajaran...</p>";

    // Jika parameter ID belum ada di URL, ambil proyek pertama dari daftar
    if (!projectId) {
      const allRes = await fetch(LIST_API, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const allData = await allRes.json().catch(() => ({}));
      if (allData.success && allData.data && allData.data.length > 0) {
        projectId = allData.data[0].id;
      } else {
        container.innerHTML = `
          <div class="max-w-2xl mx-auto text-center py-12">
            <h3 class="text-lg font-bold text-gray-800">Belum Ada Proyek Ditugaskan</h3>
            <a href="proyek.html" class="text-blue-600 text-sm mt-3 inline-block">← Kembali ke daftar proyek</a>
          </div>
        `;
        return;
      }
    }

    const res = await fetch(apiUrl(`/api/projects/${projectId}`), {
      headers: { Authorization: `Bearer ${token}` },
    });

    const result = await res.json().catch(() => ({}));

    if (!res.ok || !result.data) {
      throw new Error(result.message || "Proyek pembelajaran tidak ditemukan.");
    }

    let classmates = [];
    try {
      const cmRes = await fetch(`${API}/classmates`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (cmRes.ok) {
        const cmData = await cmRes.json();
        if (cmData.success && Array.isArray(cmData.data))
          classmates = cmData.data;
      }
    } catch (e) {}

    const p = result.data;
    const sub = p.my_submission;
    const userJson = sessionStorage.getItem("user");
    const userObj = userJson ? JSON.parse(userJson) : {};
    const userId = userObj.id || 5;
    if (classmates.length === 0 && userObj.id) {
      classmates = [
        {
          id: userObj.id,
          nama: userObj.nama || "Saya",
          nis: userObj.nis || "-",
        },
      ];
    }

    let statusText = "Belum dikumpulkan";
    let statusClass = "text-yellow-700 bg-yellow-100";
    if (sub) {
      if (sub.submission_status === "dinilai") {
        statusText = `Sudah Dinilai (Nilai: ${sub.nilai})`;
        statusClass = "text-emerald-800 bg-emerald-100";
      } else if (sub.submission_status === "menunggu_penilaian") {
        statusText = "Menunggu Penilaian Guru";
        statusClass = "text-blue-800 bg-blue-100";
      } else if (sub.submission_status === "revisi") {
        statusText = "Perlu Revisi";
        statusClass = "text-amber-800 bg-amber-100";
      }
    }

    container.innerHTML = `
      <a href="proyek.html" class="text-gray-500 hover:text-blue-600 text-sm inline-flex items-center gap-1 mb-4 font-semibold transition">
        ← Kembali ke daftar proyek
      </a>

      <!-- HERO BANNER PROYEK -->
      <div class="bg-white rounded-2xl shadow-sm border border-blue-100 p-6 md:p-8 mb-8">
        <div class="flex gap-2 mb-3 flex-wrap items-center">
          <span class="bg-blue-100 text-blue-700 text-xs font-bold px-3 py-1 rounded-full">Project-Based Learning</span>
          <span class="bg-indigo-100 text-indigo-700 text-xs font-bold px-3 py-1 rounded-full">
            Target: ${escapeHTML(p.nama_kelas ? `Kelas ${p.nama_kelas}` : "Semua Kelas")}
          </span>
          <span class="bg-yellow-100 text-yellow-700 text-xs font-bold px-3 py-1 rounded-full">
            Batas waktu: ${formatTanggal(p.batas)}
          </span>
        </div>
        <h1 class="text-2xl md:text-3xl font-bold text-gray-800 mb-2">
          ${escapeHTML(p.judul)}
        </h1>
        <p class="text-xs text-gray-400 mb-3">Guru Wali: ${escapeHTML(p.nama_guru || "Guru")}</p>
        <p class="text-gray-600 text-sm leading-relaxed max-w-3xl whitespace-pre-wrap">
          ${escapeHTML(p.deskripsi)}
        </p>
        <div class="mt-4 pt-3 border-t border-gray-100 flex items-center gap-2 text-sm">
          <span class="text-gray-500">Status Tugas:</span>
          <span class="font-bold px-3 py-0.5 rounded-full text-xs ${statusClass}">${statusText}</span>
        </div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <!-- TAHAPAN PROYEK (2/3 KOLOM) -->
        <div class="lg:col-span-2 space-y-4">
          <h2 class="text-xl font-bold text-gray-800 mb-3">Tahapan Pengerjaan Proyek (PjBL)</h2>

          <div class="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm">
            <h3 class="font-bold text-gray-800 text-base">1. Orientasi Masalah</h3>
            <p class="text-sm text-gray-600 my-1.5 leading-relaxed">
              Pelajari modul mikrokontroler Arduino Uno, analisis prinsip kerja sensor dan aktuator sesuai instruksi tugas proyek.
            </p>
            <a href="materi.html" class="text-blue-600 hover:underline text-xs font-semibold inline-flex items-center gap-1">
              Buka Modul Pembelajaran →
            </a>
          </div>

          <div class="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm">
            <h3 class="font-bold text-gray-800 text-base">2. Perencanaan Proyek</h3>
            <p class="text-sm text-gray-600 my-1 leading-relaxed">
              Susun diagram blok rangkaian, skematik penempatan pin Arduino, siapkan komponen elektronika yang dibutuhkan, serta koordinasikan pembagian tugas kelompok.
            </p>
          </div>

          <div class="bg-white p-5 rounded-2xl border-l-4 border-blue-600 shadow-sm">
            <h3 class="font-bold text-blue-900 text-base">3. Pelaksanaan Proyek</h3>
            <p class="text-sm text-gray-700 my-1 leading-relaxed">
              Rakit rangkaian pada breadboard, tulis kode program di Arduino IDE, lalu lakukan upload sketch ke mikrokontroler Arduino Uno untuk pengujian awal.
            </p>
          </div>

          <div class="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm">
            <h3 class="font-bold text-gray-800 text-base">4. Monitoring Proyek</h3>
            <p class="text-sm text-gray-600 my-1 leading-relaxed">
              Konsultasikan kendala teknis atau error sketch dengan Guru Wali untuk memastikan prototipe berfungsi stabil.
            </p>
          </div>

          <div class="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm">
            <h3 class="font-bold text-gray-800 text-base">5. Presentasi dan Evaluasi</h3>
            <p class="text-sm text-gray-600 my-1 leading-relaxed">
              Susun laporan akhir, rekam video demonstrasi prototipe, dan kumpulkan melalui formulir pengumpulan di samping.
            </p>
          </div>

          <!-- KARTU HASIL PENGUMPULAN JIKA SUDAH DISUBMIT -->
          ${
            sub
              ? `
            <div class="bg-blue-50 border border-blue-200 rounded-2xl p-6 mt-6">
              <h3 class="font-bold text-blue-900 text-base mb-2 flex items-center gap-2">
                <span>✅</span> Pengumpulan Tugas Kelompok Anda
              </h3>
              <div class="text-xs text-blue-800 space-y-1.5 mt-2">
                ${sub.nama_kelompok ? `<p><b>Kelompok:</b> ${escapeHTML(sub.nama_kelompok)}</p>` : ""}
                <p><b>Waktu Dikirim:</b> ${new Date(sub.submitted_at).toLocaleString("id-ID")}</p>
                <p><b>Status:</b> <span class="capitalize font-semibold">${sub.submission_status.replace("_", " ")}</span></p>
                ${sub.file_laporan ? `<p><b>File Laporan:</b> <a href="${sub.file_laporan}" target="_blank" class="text-blue-700 underline font-semibold">Buka Laporan di Google Drive</a></p>` : ""}
                ${sub.tautan_video ? `<p><b>Video Demo:</b> <a href="${sub.tautan_video}" target="_blank" class="text-blue-700 underline font-semibold">${escapeHTML(sub.tautan_video)}</a></p>` : ""}
                ${
                  Array.isArray(sub.members) && sub.members.length > 0
                    ? `
                  <div class="mt-3 pt-2 border-t border-blue-200">
                    <p class="font-bold text-blue-900 mb-1.5">Anggota Kelompok &amp; Role:</p>
                    <div class="space-y-1">
                      ${sub.members
                        .map(
                          (mem) => `
                        <div class="flex items-center justify-between bg-white/80 px-2.5 py-1.5 rounded-lg">
                          <span>${escapeHTML(mem.nama)} <span class="text-blue-600 font-semibold">(${escapeHTML(mem.role_kelompok)})</span></span>
                          <span class="font-bold ${mem.nilai !== null && mem.nilai !== undefined ? "text-emerald-700" : "text-gray-400"}">
                            ${mem.nilai !== null && mem.nilai !== undefined ? `Nilai: ${mem.nilai}` : "Belum dinilai"}
                          </span>
                        </div>
                      `,
                        )
                        .join("")}
                    </div>
                  </div>
                `
                    : ""
                }
                ${
                  sub.nilai !== null && sub.nilai !== undefined
                    ? `
                  <div class="mt-3 p-3 bg-white rounded-xl border border-blue-200">
                    <p class="text-sm font-bold text-emerald-700">Nilai Anda${sub.role_kelompok ? ` (${escapeHTML(sub.role_kelompok)})` : ""}: ${sub.nilai}</p>
                    <p class="text-xs text-gray-600 mt-1"><b>Catatan Guru:</b> ${escapeHTML(sub.feedback || "Tugas telah diperiksa dengan baik.")}</p>
                  </div>
                `
                    : ""
                }
              </div>
            </div>
          `
              : ""
          }
        </div>

        <!-- FORM PENGUMPULAN PROYEK (1/3 KOLOM) -->
        <div class="bg-white rounded-2xl shadow-lg p-6 border border-indigo-100 h-fit">
          <h2 class="font-bold text-gray-800 text-lg mb-1">Form Pengumpulan Tugas Kelompok</h2>
          <p class="text-xs text-gray-400 mb-4">Tentukan anggota kelompok &amp; role masing-masing, lalu unggah hasil proyek.</p>

          <div id="submissionAlert" class="hidden mb-4 p-3 rounded-xl text-xs"></div>

          <form id="submissionForm" class="space-y-4 text-sm">
            <div>
              <label class="block text-xs font-bold text-gray-600 mb-1">
                Nama Kelompok <span class="text-red-500">*</span>
              </label>
              <input type="text" id="sub-nama-kelompok" required placeholder="Contoh: Kelompok 1 - Smart Home" class="field text-xs">
            </div>

            <div class="bg-gray-50 border border-gray-200 rounded-xl p-3 space-y-2">
              <div class="flex items-center justify-between">
                <label class="text-xs font-bold text-gray-700">Anggota &amp; Role Kelompok</label>
                <button type="button" id="btnAddMemberRow" class="text-[11px] font-semibold text-blue-600 hover:underline">+ Tambah Anggota</button>
              </div>
              <div id="groupMembersList" class="space-y-2"></div>
              <p class="text-[10px] text-gray-400">Role tersedia: Ketua, Programing, dan Documenting.</p>
            </div>

            <div>
              <label class="block text-xs font-bold text-gray-600 mb-1">
                Tautan Video Demonstrasi <span class="text-gray-400 font-normal">(YouTube / Google Drive)</span>
              </label>
              <input type="url" id="sub-video" placeholder="https://youtube.com/..." class="field text-xs">
            </div>

            <div>
              <label class="block text-xs font-bold text-gray-600 mb-1">
                Laporan Proyek &amp; Dokumentasi <span class="text-red-500">*</span>
              </label>
              <input type="file" id="sub-file" required class="w-full text-xs text-gray-500 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100">
              <p class="text-[11px] text-gray-400 mt-1">Unggah file laporan PDF atau arsip ZIP (Maksimal 20 MB).</p>
            </div>

            <button type="submit" id="btn-submit-proyek" class="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 rounded-xl text-sm transition shadow-md">
              ${sub ? "Kirim Ulang / Perbarui Tugas" : "Kirim Tugas Proyek"}
            </button>
          </form>

          <p class="mt-4 p-3 bg-yellow-50 rounded-xl text-[11px] text-yellow-700 leading-relaxed">
            💡 <b>Tips:</b> Pastikan tautan video dapat diakses oleh guru. File laporan tersimpan aman secara otomatis di Google Drive cloud storage.
          </p>
        </div>
      </div>
    `;

    // Builder anggota & role kelompok
    const membersListEl = document.getElementById("groupMembersList");
    const btnAddMember = document.getElementById("btnAddMemberRow");

    function createMemberRow(defaultUserId = "", defaultRole = "Ketua") {
      const row = document.createElement("div");
      row.className = "flex gap-1.5 items-center member-row";
      const opts = classmates
        .map(
          (c) =>
            `<option value="${c.id}" ${String(c.id) === String(defaultUserId) ? "selected" : ""}>${escapeHTML(c.nama)} (${escapeHTML(c.nis || "-")})</option>`,
        )
        .join("");
      row.innerHTML = `
        <select class="member-user field bg-white text-xs flex-1 py-1.5">
          <option value="">Pilih siswa...</option>
          ${opts}
        </select>
        <select class="member-role field bg-white text-xs w-32 py-1.5">
          <option value="Ketua" ${defaultRole === "Ketua" ? "selected" : ""}>Ketua</option>
          <option value="Programing" ${defaultRole === "Programing" ? "selected" : ""}>Programing</option>
          <option value="Documenting" ${defaultRole === "Documenting" ? "selected" : ""}>Documenting</option>
        </select>
        <button type="button" class="btn-remove-member text-red-500 hover:text-red-700 text-sm font-bold px-1.5" title="Hapus">&times;</button>
      `;
      row.querySelector(".btn-remove-member").onclick = () => {
        if (membersListEl.querySelectorAll(".member-row").length > 1) {
          row.remove();
        }
      };
      membersListEl.appendChild(row);
    }

    if (membersListEl) {
      createMemberRow(userId, "Ketua");
      if (classmates.length > 1) createMemberRow("", "Programing");
      if (classmates.length > 2) createMemberRow("", "Documenting");
      if (btnAddMember) {
        btnAddMember.onclick = () => createMemberRow("", "Documenting");
      }
    }

    // Event listener submit form pengumpulan
    const subForm = document.getElementById("submissionForm");
    if (subForm) {
      subForm.onsubmit = async (e) => {
        e.preventDefault();
        const fileInput = document.getElementById("sub-file");
        const videoInput = document.getElementById("sub-video");
        const namaKelompokInput = document.getElementById("sub-nama-kelompok");
        const alertBox = document.getElementById("submissionAlert");
        const btn = document.getElementById("btn-submit-proyek");

        if (!fileInput.files || fileInput.files.length === 0) {
          alertBox.className =
            "mb-4 p-3 rounded-xl text-xs bg-red-50 text-red-700 border border-red-200";
          alertBox.textContent =
            "Silakan pilih file laporan yang akan diunggah.";
          alertBox.classList.remove("hidden");
          return;
        }

        const members = [];
        const seenIds = new Set();
        document
          .querySelectorAll("#groupMembersList .member-row")
          .forEach((row) => {
            const uid = Number(row.querySelector(".member-user").value);
            const role = row.querySelector(".member-role").value;
            if (uid && !seenIds.has(uid)) {
              seenIds.add(uid);
              members.push({ user_id: uid, role_kelompok: role });
            }
          });

        if (members.length === 0) {
          alertBox.className =
            "mb-4 p-3 rounded-xl text-xs bg-red-50 text-red-700 border border-red-200";
          alertBox.textContent =
            "Pilih minimal satu anggota kelompok beserta rolenya.";
          alertBox.classList.remove("hidden");
          return;
        }

        const formData = new FormData();
        formData.append("user_id", userId);
        formData.append("proyek_id", projectId);
        formData.append("nama_kelompok", namaKelompokInput?.value.trim() || "");
        formData.append("members", JSON.stringify(members));
        formData.append("tautan_video", videoInput.value.trim() || "");
        formData.append("file_laporan", fileInput.files[0]);

        btn.disabled = true;
        btn.textContent = "Mengunggah file ke Google Drive...";

        try {
          const token = sessionStorage.getItem("token");
          const subRes = await fetch(apiUrl("/api/submission"), {
            method: "POST",
            headers: token ? { Authorization: `Bearer ${token}` } : {},
            body: formData,
          });

          const subData = await subRes.json().catch(() => ({}));

          if (!subRes.ok) {
            throw new Error(
              subData.message || "Gagal mengumpulkan tugas proyek.",
            );
          }

          alertBox.className =
            "mb-4 p-3 rounded-xl text-xs bg-green-50 text-green-700 border border-green-200";
          alertBox.textContent =
            "Tugas proyek berhasil dikumpulkan dan tersimpan di cloud Google Drive!";
          alertBox.classList.remove("hidden");

          setTimeout(() => {
            initDetailProyekSiswaPage();
          }, 1500);
        } catch (err) {
          alertBox.className =
            "mb-4 p-3 rounded-xl text-xs bg-red-50 text-red-700 border border-red-200";
          alertBox.textContent = err.message;
          alertBox.classList.remove("hidden");
        } finally {
          btn.disabled = false;
          btn.textContent = sub
            ? "Kirim Ulang / Perbarui Tugas"
            : "Kirim Tugas Proyek";
        }
      };
    }
  } catch (error) {
    container.innerHTML = `
      <div class="bg-red-50 border border-red-200 text-red-700 rounded-xl p-6 max-w-2xl mx-auto my-8">
        <h3 class="font-bold">Gagal memuat detail proyek</h3>
        <p class="text-sm mt-1">${escapeHTML(error.message)}</p>
        <a href="proyek.html" class="inline-block mt-3 text-blue-600 text-sm font-semibold">← Kembali ke daftar proyek</a>
      </div>
    `;
  }
}
