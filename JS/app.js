/**
 * ===== app.js - Ortak JavaScript İşlevleri =====
 * 
 * Bu dosya tüm sayfalarda ortak olarak kullanılan işlevleri içerir:
 * 1. Navigasyon menüsü oluşturma
 * 2. Sayfa başı düğmesi (Back to Top)
 * 3. Mobil menü (hamburger)
 * 4. Sayfa özel işlevleri
 */

// ===== 1. NAVİGASYON MENÜSÜ =====

/**
 * Sayfanın <header> etiketine navigasyon çubuğunu ekler.
 * Bu fonksiyon sayesinde her HTML sayfasında nav kodunu tekrar
 * yazmamıza gerek kalmaz - tek bir yerden yönetiriz.
 */
function createNav() {
    const user = getCurrentUser();
    const currentPage = window.location.pathname.split('/').pop() || 'index.html';
    
    // Navigasyon linkleri - her sayfa için bir bağlantı
    const links = [
        { href: 'index.html', label: 'Ana Sayfa', icon: '🏠' },
        { href: 'catalog.html', label: 'Katalog', icon: '📚' },
        { href: 'kategori.html', label: 'Kategoriler', icon: '🏷️' },
        { href: 'about.html', label: 'Hakkımızda', icon: 'ℹ️' },
        { href: 'contact.html', label: 'İletişim', icon: '📞' }
    ];
    
    // Kullanıcı giriş yapmışsa ek linkler
    if (user) {
        links.push({ href: 'profile.html', label: 'Profilim', icon: '👤' });
        links.push({ href: 'dashboard.html', label: 'Panelim', icon: '📊' });
        links.push({ href: 'my-books.html', label: 'Kitaplarım', icon: '📖' });
        if (user.role === 'admin') {
            links.push({ href: 'admin.html', label: 'Yönetim', icon: '⚙️' });
        }
    }
    
    // Giriş/Çıkış linkleri
    if (user) {
        links.push({ href: '#', label: 'Çıkış (' + user.username + ')', icon: '🚪', onclick: 'logoutUser(); return false;' });
    } else {
        links.push({ href: 'login.html', label: 'Giriş', icon: '🔑' });
        links.push({ href: 'register.html', label: 'Kayıt', icon: '📝' });
    }
    
    // Nav HTML'ini oluştur
    let navHTML = `
        <nav class="navbar">
            <a href="index.html" class="nav-logo">📚 Kütüphane</a>
            <span class="hamburger" onclick="toggleMenu()">☰</span>
            <ul class="nav-links" id="navLinks">
    `;
    
    links.forEach(link => {
        const isActive = currentPage === link.href || 
                        (currentPage === '' && link.href === 'index.html');
        const activeClass = isActive ? 'active' : '';
        const onclick = link.onclick ? ` onclick="${link.onclick}"` : '';
        navHTML += `
            <li><a href="${link.href}" class="${activeClass}"${onclick}>${link.icon} ${link.label}</a></li>
        `;
    });
    
    navHTML += `
            </ul>
        </nav>
    `;
    
    // Sayfada <header> varsa içine ekle, yoksa body'nin başına ekle
    const header = document.querySelector('header');
    if (header) {
        header.innerHTML = navHTML;
    } else {
        const body = document.body;
        body.insertAdjacentHTML('afterbegin', navHTML);
    }
}

/**
 * Mobil menüyü açıp kapatır (hamburger menü).
 */
function toggleMenu() {
    const nav = document.getElementById('navLinks');
    if (nav) {
        nav.classList.toggle('show');
    }
}

// ===== 2. FOOTER OLUŞTURMA =====

/**
 * Sayfanın sonuna Endülüs temalı footer ekler.
 * Tüm sayfalarda tutarlı bir footer görünümü sağlar.
 */
function createFooter() {
    const user = getCurrentUser();
    const year = new Date().getFullYear();

    let footerHTML = `
        <footer>
            <div class="footer-arch"></div>
            <div class="footer-content">
                <div class="footer-col">
                    <h4>📚 Kütüphane</h4>
                    <p>Endülüs mimarisinden ilham alan<br>modern kütüphane deneyimi.</p>
                </div>
                <div class="footer-col">
                    <h4>🔗 Hızlı Linkler</h4>
                    <a href="index.html">Ana Sayfa</a>
                    <a href="catalog.html">Katalog</a>
                    <a href="kategori.html">Kategoriler</a>
                    <a href="about.html">Hakkımızda</a>
                    <a href="contact.html">İletişim</a>
    `;

    if (user) {
        footerHTML += `
                    <a href="profile.html">Profilim</a>
                    <a href="dashboard.html">Panelim</a>
                    <a href="my-books.html">Kitaplarım</a>
        `;
        if (user.role === 'admin') {
            footerHTML += `<a href="admin.html">Yönetim</a>`;
        }
    } else {
        footerHTML += `
                    <a href="login.html">Giriş</a>
                    <a href="register.html">Kayıt</a>
        `;
    }

    footerHTML += `
                </div>
                <div class="footer-col">
                    <h4>📞 İletişim</h4>
                    <a href="mailto:iletisim@kutuphane.edu.tr">📧 iletisim@kutuphane.edu.tr</a>
                    <a href="tel:+902125550100">📞 +90 (212) 555 01 00</a>
                    <a href="https://www.tbmm.gov.tr/" target="_blank">🔗 TBMM Kütüphanesi</a>
                    <a href="https://www.mk.gov.tr/" target="_blank">🔗 Milli Kütüphane</a>
                </div>
            </div>
            <div class="footer-bottom">
                <p>© ${year} Kütüphane Yönetim Sistemi | Tüm hakları saklıdır.</p>
            </div>
        </footer>
    `;

    // <footer> etiketi varsa içini doldur, yoksa body sonuna ekle
    const footerEl = document.querySelector('footer');
    if (footerEl) {
        footerEl.outerHTML = footerHTML;
    } else {
        document.body.insertAdjacentHTML('beforeend', footerHTML);
    }
}

// ===== 3. SAYFA BAŞI (BACK TO TOP) DÜĞMESİ =====

/**
 * Sayfa başı düğmesini oluşturur ve kaydırma olayını dinler.
 * Kullanıcı 300px'den fazla aşağı kaydırdığında düğme görünür olur.
 */
function createBackToTop() {
    // Düğme HTML'ini body'nin sonuna ekle
    const btn = document.createElement('button');
    btn.id = 'backToTop';
    btn.innerHTML = '⬆';
    btn.title = 'Sayfa Başına Dön';
    btn.onclick = function() {
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    document.body.appendChild(btn);
    
    // Kaydırma olayını dinle
    window.onscroll = function() {
        if (document.body.scrollTop > 300 || document.documentElement.scrollTop > 300) {
            btn.style.display = 'block';
        } else {
            btn.style.display = 'none';
        }
    };
}

// ===== 4. GENEL SAYFA BAŞLATMA =====

/**
 * Sayfa yüklendiğinde çalışacak ortak başlatma işlemleri.
 * document.addEventListener('DOMContentLoaded', ...) ile sayfa
 * hazır olduğunda tetiklenir.
 */
document.addEventListener('DOMContentLoaded', function() {
    // Navigasyonu oluştur
    createNav();
    
    // Footer'ı oluştur (sayfada <footer> varsa onu kullan, yoksa ekle)
    createFooter();
    
    // Sayfanın uzun olup olmadığını kontrol et ve Back to Top ekle
    // Eğer sayfa içeriği ekran yüksekliğinden büyükse düğmeyi göster
    setTimeout(() => {
        if (document.body.scrollHeight > window.innerHeight) {
            createBackToTop();
        }
    }, 100);
});

// ===== 5. SAYFA ÖZEL YARDIMCI FONKSİYONLAR =====

/**
 * URL'den parametre okur (örn: book-detail.html?id=5)
 * @param {string} name - Parametre adı
 * @returns {string|null} Parametre değeri veya null
 */
function getURLParameter(name) {
    const urlParams = new URLSearchParams(window.location.search);
    return urlParams.get(name);
}

/**
 * localStorage'dan veritabanı durumuna göre mesaj gösterir.
 */
function showMessage(elementId, message, type) {
    const el = document.getElementById(elementId);
    if (el) {
        el.textContent = message;
        el.className = 'alert alert-' + type;
        el.style.display = 'block';
    }
}

/**
 * İlk harfi büyük yapar.
 */
function capitalize(str) {
    if (!str) return '';
    return str.charAt(0).toUpperCase() + str.slice(1);
}

/**
 * Tarihi formatlar (GG.AA.YYYY).
 */
function formatDate(dateStr) {
    if (!dateStr) return '-';
    const d = new Date(dateStr);
    return d.toLocaleDateString('tr-TR');
}

/**
 * Vade tarihi geçmiş mi kontrol eder.
 */
function isOverdue(dueDateStr) {
    if (!dueDateStr) return false;
    const due = new Date(dueDateStr);
    const now = new Date();
    return due < now;
}
