/**
 * ===== database.js - sql.js ile Veritabanı Yönetimi =====
 * 
 * sql.js, SQLite veritabanını tarayıcı içinde çalıştıran bir JavaScript kütüphanesidir.
 * WebAssembly (WASM) kullanarak C dilinde yazılmış SQLite'ı tarayıcıya taşır.
 * 
 * Nasıl çalışır:
 * 1. CDN'den sql-wasm.js yüklenir (index.html'de <script> etiketi ile)
 * 2. initSqlJs() fonksiyonu WASM modülünü başlatır (Promise döndürür)
 * 3. new SQL.Database() ile RAM'de bir SQLite veritabanı oluşturulur
 * 4. db.run(SQL) ile sorgular çalıştırılır
 * 5. db.export() ile tüm DB binary olarak dışa aktarılır
 * 6. localStorage'a kaydedilir ve sonraki sayfa yüklemelerinde geri yüklenir
 * 
 * Bu sayede hiçbir backend sunucusu olmadan, tamamen tarayıcıda
 * kalıcı bir SQLite veritabanı çalıştırabiliriz.
 */

// ===== 1. KÜRESEL DEĞİŞKENLER =====
let db = null;          // SQLite veritabanı nesnesi
let SQL = null;         // sql.js modül referansı
let dbReady = false;    // Veritabanının hazır olup olmadığını takip eder

// Veritabanı hazır olduğunda çalışacak callback fonksiyonlarını bekletmek için
const dbCallbacks = [];

/**
 * Veritabanı hazır olduğunda çalıştırılacak fonksiyonları kaydeder.
 * Eğer veritabanı zaten hazırsa callback hemen çalışır.
 * Eğer başlatma hatası olmuşsa callback 3 saniye sonra zaten çalışır (hata durumu).
 * @param {Function} callback - DB hazır olunca çağrılacak fonksiyon
 */
function onDBReady(callback) {
    if (dbReady) {
        callback();
    } else {
        dbCallbacks.push(callback);
        // 5 saniye sonra hala hazır değilse yine de callback'i çalıştır
        // (böylece sayfa sonsuz "yükleniyor" durumunda kalmaz)
        setTimeout(() => {
            if (!dbReady) {
                callback();
            }
        }, 5000);
    }
}

// ===== 2. BASİT ŞİFRELEME FONKSİYONU =====
/**
 * Basit bir hash fonksiyonu - şifreleri düz metin yerine hash'lenmiş olarak saklar.
 * Not: Bu proje için yeterlidir. Gerçek bir uygulamada bcrypt gibi
 * güvenli bir kütüphane kullanılmalıdır.
 * 
 * dj2b hash algoritmasının basitleştirilmiş versiyonu:
 * Her karakterin ASCII değerini alır, bir başlangıç hash değeri ile
 * çarparak ve toplayarak karıştırır.
 */
function hashPassword(password) {
    let hash = 5381;
    for (let i = 0; i < password.length; i++) {
        hash = ((hash << 5) + hash) + password.charCodeAt(i);
    }
    // 32-bit işaretli tamsayıya çevirip 36 tabanında (0-9,a-z) yaz
    return 'h' + (hash >>> 0).toString(36);
}

// ===== 3. VERİTABANI BAŞLATMA =====
/**
 * Ana başlatma fonksiyonu.
 * 
 * initSqlJs() çağrısı:
 * - sql.js kütüphanesinin WebAssembly binary'sini (sql-wasm.wasm) yükler
 * - Bu binary yaklaşık 1.2MB boyutundadır ve SQLite motorunun derlenmiş halidir
 * - Yükleme tamamlandığında SQL modülü döner (Promise ile asenkron)
 */
async function initDatabase() {
    try {
        // sql.js modülünü başlat (WASM yüklenir)
        //
        // locateFile: WASM dosyasının nereden yükleneceğini belirtir.
        // Varsayılan olarak sql.js, sql-wasm.wasm'ı sayfanın bulunduğu
        // klasörde arar (file:///...). Ancak biz CDN'den yüklediğimiz için
        // CDN adresini göstermeliyiz, yoksa "file:///C:/.../sql-wasm.wasm"
        // adresinde arar ve bulamaz.
        SQL = await initSqlJs({
            locateFile: function(file) {
                return 'https://cdn.jsdelivr.net/npm/sql.js@1.8.0/dist/' + file;
            }
        });
        
        // Önce localStorage'da kayıtlı veritabanı var mı kontrol et
        const savedDB = localStorage.getItem('libraryDB');
        let loaded = false;
        
        if (savedDB) {
            try {
                // Kayıtlı DB varsa, JSON'dan Uint8Array'e çevir ve yükle
                // db.export() binary (Uint8Array) verir, localStorage'a JSON.stringify ile kaydederiz
                const buffer = new Uint8Array(JSON.parse(savedDB));
                db = new SQL.Database(buffer);
                loaded = true;
            } catch (e) {
                console.warn('⚠️ Kayıtlı veritabanı bozuk, sıfırdan oluşturuluyor:', e.message);
                localStorage.removeItem('libraryDB');
            }
        }
        
        if (!loaded) {
            // Kayıtlı DB yoksa veya bozuksa, sıfırdan oluştur
            db = new SQL.Database();
            createTables();
            seedData();
            saveDatabase(); // İlk kayıt
        }
        
        // Tabloların varlığından emin ol (yeni sütun eklenmiş olabilir)
        createTables();
        
        dbReady = true;
        
        // Bekleyen callback'leri çalıştır
        dbCallbacks.forEach(cb => cb());
        dbCallbacks.length = 0;
        
        console.log('✅ SQLite veritabanı başarıyla başlatıldı.');
        
    } catch (error) {
        console.error('❌ Veritabanı başlatma hatası:', error);
        // Hatayı göstermek için DOM hazır olana kadar bekle (maks 3sn)
        var tryShowError = function(n) {
            if (n > 30) return; // 3 saniye geçtiyse vazgeç
            var msg = document.getElementById('message');
            if (!msg) {
                msg = document.querySelector('.container > .alert') || document.querySelector('.card');
                if (!msg) { setTimeout(function() { tryShowError(n + 1); }, 100); return; }
            }
            // #message yoksa kendimiz oluştur
            if (!document.getElementById('message')) {
                msg = document.createElement('div');
                msg.id = 'message';
                msg.style.cssText = 'max-width:700px;margin:20px auto;padding:15px;background:#f8d7da;color:#721c24;border:2px solid #f5c6cb;border-radius:10px;text-align:center;font-size:15px;font-weight:bold;';
                var container = document.querySelector('.container');
                if (container) container.insertBefore(msg, container.firstChild);
                else document.body.insertBefore(msg, document.body.firstChild);
            } else {
                msg = document.getElementById('message');
            }
            msg.textContent = '❌ Veritabanı yüklenemedi! (' + error.message + '). İnternet bağlantınızı kontrol edip sayfayı yenileyin.';
            msg.className = 'alert alert-error';
            msg.style.display = 'block';
        };
        setTimeout(function() { tryShowError(0); }, 300);
    }
}

// ===== 4. VERİTABANINI KAYDET/YÜKLE (localStorage) =====
/**
 * Veritabanını localStorage'a kaydeder.
 * 
 * db.export(): SQLite veritabanının tüm içeriğini Uint8Array (binary) olarak dışa aktarır.
 * localStorage sadece string kabul ettiği için:
 *   1. Uint8Array -> normal Array'e çeviririz
 *   2. JSON.stringify ile string'e çeviririz
 *   3. localStorage.setItem ile saklarız
 * 
 * Bu sayede sayfa yenilense veya başka bir sayfaya geçilse bile
 * veritabanı korunur.
 */
function saveDatabase() {
    if (!db) return;
    try {
        const data = db.export();
        const string = JSON.stringify(Array.from(data));
        localStorage.setItem('libraryDB', string);
    } catch (e) {
        console.error('Veritabanı kaydedilemedi:', e);
    }
}

/**
 * Otomatik kaydetme - her yazma işleminden sonra veritabanını kaydeder.
 * Mutation gözlemcisi gibi davranır, her db.run() çağrısından sonra
 * saveDatabase() çağrılması mantıklıdır.
 */
function autoSave() {
    saveDatabase();
}

// ===== 5. TABLOLARI OLUŞTURMA =====
/**
 * SQL CREATE TABLE komutları ile veritabanı şemasını oluşturur.
 * 
 * IF NOT EXISTS: Tablo zaten varsa tekrar oluşturmaz (hata vermez)
 * 
 * Tablo Yapısı:
 * - users: Kullanıcı hesap bilgilerini saklar
 * - books: Kitap envanterini saklar
 * - borrowed_books: Ödünç alma işlemlerini takip eder
 */
function createTables() {
    // Kullanıcılar tablosu
    // AUTOINCREMENT: Her yeni kayıt için otomatik artan ID
    // UNIQUE: Aynı username/email ile iki kayıt olamaz
    // DEFAULT: Atanmazsa varsayılan değer kullanılır
    db.run(`
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            email TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            full_name TEXT DEFAULT '',
            role TEXT DEFAULT 'user',
            profile_image TEXT DEFAULT '',
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    `);
    // Eski veritabanında profile_image sütunu yoksa ekle (ALTER TABLE)
    try { db.run(`ALTER TABLE users ADD COLUMN profile_image TEXT DEFAULT ''`); } catch(e) {}
    
    // Kitaplar tablosu
    db.run(`
        CREATE TABLE IF NOT EXISTS books (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            author TEXT NOT NULL,
            isbn TEXT UNIQUE,
            category TEXT DEFAULT 'Genel',
            publish_year INTEGER,
            copies_available INTEGER DEFAULT 1,
            total_copies INTEGER DEFAULT 1,
            description TEXT DEFAULT '',
            cover_image TEXT DEFAULT ''
        )
    `);
    
    // Ödünç alınan kitaplar tablosu
    // FOREIGN KEY: Diğer tablolardaki kayıtlara referans verir
    // ON DELETE CASCADE: Kullanıcı silinirse, ona ait tüm kayıtlar da silinir
    db.run(`
        CREATE TABLE IF NOT EXISTS borrowed_books (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            book_id INTEGER NOT NULL,
            borrow_date DATETIME DEFAULT CURRENT_TIMESTAMP,
            due_date DATETIME,
            return_date DATETIME,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
            FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
        )
    `);
}

// ===== 6. ÖRNEK VERİLER =====
/**
 * Veritabanı ilk oluşturulduğunda çalıştırılır.
 * Kütüphaneyi kullanıma hazır hale getirmek için örnek kitaplar
 * ve bir admin hesabı ekler.
 */
function seedData() {
    // Varsayılan admin kullanıcısı
    // Şifre: admin123 (hash'lenmiş hali saklanır)
    db.run(`
        INSERT OR IGNORE INTO users (username, email, password, full_name, role)
        VALUES ('admin', 'admin@kutuphane.com', '${hashPassword('admin123')}', 'Kütüphane Yöneticisi', 'admin')
    `);
    
    // Örnek kullanıcı (demo amaçlı)
    db.run(`
        INSERT OR IGNORE INTO users (username, email, password, full_name, role)
        VALUES ('ogrenci', 'ogrenci@okul.edu.tr', '${hashPassword('123456')}', 'Ali Öğrenci', 'user')
    `);
    
    // ===== Örnek Kitaplar =====
    // Her kitap için: başlık, yazar, ISBN, kategori, yıl, stok adedi, açıklama
    const books = [
        {
            title: 'Suç ve Ceza',
            author: 'Fyodor Dostoyevski',
            isbn: '978-975-07-1001-2',
            category: 'Roman',
            year: 1866,
            copies: 3,
            desc: 'Rus edebiyatının başyapıtı. Raskolnikov\'un işlediği cinayet ve ardından yaşadığı psikolojik çöküşü anlatır.'
        },
        {
            title: 'Sefiller',
            author: 'Victor Hugo',
            isbn: '978-975-07-1002-9',
            category: 'Roman',
            year: 1862,
            copies: 2,
            desc: 'Jean Valjean\'ın adalet, ahlak ve kurtuluş arayışını konu alan görkemli bir eser.'
        },
        {
            title: '1984',
            author: 'George Orwell',
            isbn: '978-975-07-1003-6',
            category: 'Bilim Kurgu',
            year: 1949,
            copies: 4,
            desc: 'Distopik bir gelecekte Büyük Birader\'in gözetimindeki totaliter bir düzeni anlatır.'
        },
        {
            title: 'Kürk Mantolu Madonna',
            author: 'Sabahattin Ali',
            isbn: '978-975-07-1004-3',
            category: 'Roman',
            year: 1943,
            copies: 5,
            desc: 'Raif Efendi\'nin geçmişte yaşadığı gizemli bir aşk hikayesini konu alır.'
        },
        {
            title: 'Fareler ve İnsanlar',
            author: 'John Steinbeck',
            isbn: '978-975-07-1005-0',
            category: 'Roman',
            year: 1937,
            copies: 2,
            desc: 'Büyük Buhran döneminde iki gezgin işçinin dostluğunu ve hayallerini anlatır.'
        },
        {
            title: 'Simyacı',
            author: 'Paulo Coelho',
            isbn: '978-975-07-1006-7',
            category: 'Kişisel Gelişim',
            year: 1988,
            copies: 3,
            desc: 'Endülüslü bir çobanın Mısır\'daki hazinesini arama yolculuğu.'
        },
        {
            title: 'Hayvan Çiftliği',
            author: 'George Orwell',
            isbn: '978-975-07-1007-4',
            category: 'Siyaset',
            year: 1945,
            copies: 4,
            desc: 'Hayvanların yönettiği bir çiftlikte totalitarizmin yükselişini hicveden alegorik roman.'
        },
        {
            title: 'Don Kişot',
            author: 'Miguel de Cervantes',
            isbn: '978-975-07-1008-1',
            category: 'Roman',
            year: 1605,
            copies: 2,
            desc: 'Yel değirmenlerine savaş açan hayalperest bir şövalyenin maceraları.'
        },
        {
            title: 'Yüz Yıllık Yalnızlık',
            author: 'Gabriel García Márquez',
            isbn: '978-975-07-1009-8',
            category: 'Roman',
            year: 1967,
            copies: 2,
            desc: 'Macondo kasabasında Buendía ailesinin yedi kuşaklık hikayesi.'
        },
        {
            title: 'Küçük Prens',
            author: 'Antoine de Saint-Exupéry',
            isbn: '978-975-07-1010-4',
            category: 'Çocuk',
            year: 1943,
            copies: 6,
            desc: 'Bir pilotun çölde tanıştığı küçük bir prensin hikayesi.'
        },
        {
            title: 'Savaş ve Barış',
            author: 'Lev Tolstoy',
            isbn: '978-975-07-1011-1',
            category: 'Tarihi Roman',
            year: 1869,
            copies: 1,
            desc: 'Napolyon Savaşları sırasında Rus aristokrasisinin destansı hikayesi.'
        },
        {
            title: 'Şeker Portakalı',
            author: 'José Mauro de Vasconcelos',
            isbn: '978-975-07-1012-8',
            category: 'Roman',
            year: 1968,
            copies: 3,
            desc: 'Brezilyalı küçük Zezé\'nin yoksulluk ve hayal gücüyle dolu dokunaklı hikayesi.'
        }
    ];
    
    // Her kitabı INSERT INTO ile veritabanına ekle
    // INSERT OR IGNORE: ISBN aynıysa tekrar ekleme (veri bütünlüğü)
    books.forEach(book => {
        db.run(`
            INSERT OR IGNORE INTO books (title, author, isbn, category, publish_year, copies_available, total_copies, description)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `, [book.title, book.author, book.isbn, book.category, book.year, book.copies, book.copies, book.desc]);
    });
}

// ===== 7. PARAMETRİK SORGU YARDIMCISI =====

/**
 * sql.js'de SELECT sorguları için parametrik sorgu yardımcısı.
 * 
 * ÖNEMLİ: db.exec() fonksiyonu parametre kabul etmez! Bu yüzden
 * parametrik SELECT sorguları için Prepared Statement kullanırız.
 * 
 * Prepared Statement nasıl çalışır:
 * 1. db.prepare(sql) - Sorguyu hazırlar (derler)
 * 2. stmt.bind(params) - Parametreleri bağlar (? işaretlerinin yerine)
 * 3. stmt.step() - Bir sonraki satıra geçer (true/false döndürür)
 * 4. stmt.getAsObject() - Geçerli satırı {sütun: değer} olarak alır
 * 5. stmt.free() - Kaynakları serbest bırakır (önemli!)
 *
 * @param {string} sql - SQL sorgusu (? parametreleri ile)
 * @param {Array} params - Parametre değerleri dizisi
 * @returns {Array} Nesne dizisi [{sutun: deger}, ...]
 */
function queryAll(sql, params = []) {
    // Veritabanı başlatılamadıysa güvenli şekilde boş sonuç dön
    if (!db) {
        console.warn('⚠️ Veritabanı henüz hazır değil:', sql);
        return [];
    }
    const stmt = db.prepare(sql);
    if (params.length > 0) {
        stmt.bind(params);
    }
    const rows = [];
    while (stmt.step()) {
        rows.push(stmt.getAsObject());
    }
    stmt.free();
    return rows;
}

/**
 * Tek satır döndüren sorgular için (ilk satırı alır).
 */
function queryOne(sql, params = []) {
    const rows = queryAll(sql, params);
    return rows.length > 0 ? rows[0] : null;
}

// ===== 8. KULLANICI İŞLEMLERİ =====


/**
 * Yeni kullanıcı kaydı oluşturur.
 * @param {string} username - Kullanıcı adı
 * @param {string} email - E-posta adresi
 * @param {string} password - Şifre (düz metin, hash'lenerek saklanır)
 * @param {string} fullName - Ad soyad
 * @returns {object} { success: bool, message: string }
 */
function registerUser(username, email, password, fullName) {
    try {
        // Önce kullanıcı adı veya email zaten kayıtlı mı kontrol et
        // queryOne: Prepared statement ile güvenli parametrik sorgu
        const existing = queryOne(`SELECT id FROM users WHERE username = ? OR email = ?`, [username, email]);
        
        if (existing) {
            return { success: false, message: 'Bu kullanıcı adı veya e-posta zaten kayıtlı!' };
        }
        
        // Şifreyi hash'le ve yeni kullanıcıyı ekle
        // ? parametreleri SQL injection'ı önler (parametrik sorgu)
        const defaultImage = 'https://picsum.photos/seed/' + username + '/200/200';
        db.run(`
            INSERT INTO users (username, email, password, full_name, profile_image)
            VALUES (?, ?, ?, ?, ?)
        `, [username, email, hashPassword(password), fullName, defaultImage]);
        
        autoSave();
        return { success: true, message: 'Kayıt başarılı! Giriş yapabilirsiniz.' };
    } catch (e) {
        return { success: false, message: 'Kayıt sırasında hata: ' + e.message };
    }
}

/**
 * Kullanıcı girişi yapar.
 * @param {string} username - Kullanıcı adı
 * @param {string} password - Şifre
 * @returns {object} { success: bool, message: string, user: object|null }
 */
function loginUser(username, password) {
    try {
        // Kullanıcıyı username ve password'e göre bul
        // queryOne: Prepared statement ile güvenli giriş sorgusu
        const user = queryOne(`
            SELECT id, username, email, full_name, role, profile_image, created_at
            FROM users WHERE username = ? AND password = ?
        `, [username, hashPassword(password)]);
        
        if (user) {
            // Oturum bilgisini localStorage'a kaydet.
            // localStorage file:// sayfalar arasında paylaşılır,
            // bu yüzden Chrome'da giriş yapınca diğer sayfalarda da tanınır.
            var json = JSON.stringify(user);
            try { localStorage.setItem('libUser', json); } catch(e) {}
            try { window.name = json; } catch(e) {}
            try { sessionStorage.setItem('currentUser', json); } catch(e) {}
            
            return { success: true, message: 'Giriş başarılı!', user: user };
        } else {
            return { success: false, message: 'Kullanıcı adı veya şifre hatalı!' };
        }
    } catch (e) {
        return { success: false, message: 'Giriş sırasında hata: ' + e.message };
    }
}

/**
 * Oturumu kapatır - window.name'deki kullanıcı bilgisini temizler.
 */
function logoutUser() {
    if (confirm('Çıkış yapmak istediğinize emin misiniz?')) {
        try { localStorage.removeItem('libUser'); } catch(e) {}
        try { window.name = ''; } catch(e) {}
        try { sessionStorage.removeItem('currentUser'); } catch(e) {}
        alert('✅ Başarıyla çıkış yapıldı.');
        window.location.href = 'login.html';
    }
}

/**
 * Şu anki oturum açmış kullanıcıyı döndürür.
 * localStorage: file:// ile açılan sayfalar arasında veri paylaşır.
 * Çoklu kaynak dener: localStorage → window.name → sessionStorage
 * @returns {object|null} Kullanıcı nesnesi veya null
 */
function getCurrentUser() {
    // localStorage (file:// sayfalar arası en güvenilir)
    try {
        const ls = localStorage.getItem('libUser');
        if (ls) {
            const data = JSON.parse(ls);
            if (data && data.id) {
                window.name = ls;
                return data;
            }
        }
    } catch(e) {}
    // window.name (ikincil)
    try {
        if (window.name) {
            const data = JSON.parse(window.name);
            if (data && data.id) {
                try { localStorage.setItem('libUser', window.name); } catch(e) {}
                return data;
            }
        }
    } catch(e) {}
    // sessionStorage (son çare)
    try {
        const ss = sessionStorage.getItem('currentUser');
        if (ss) {
            const data = JSON.parse(ss);
            if (data && data.id) {
                try { localStorage.setItem('libUser', ss); } catch(e) {}
                try { window.name = ss; } catch(e) {}
                return data;
            }
        }
    } catch(e) {}
    return null;
}

/**
 * Kullanıcının giriş yapıp yapmadığını kontrol eder.
 * @returns {boolean}
 */
function isLoggedIn() {
    return getCurrentUser() !== null;
}

/**
 * Kullanıcının admin olup olmadığını kontrol eder.
 * @returns {boolean}
 */
function isAdmin() {
    const user = getCurrentUser();
    return user && user.role === 'admin';
}

/**
 * Giriş yapmamış kullanıcıları login sayfasına yönlendirir.
 * Korumalı sayfalarda çağrılır.
 */
function requireAuth() {
    if (!isLoggedIn()) {
        window.location.href = 'login.html';
    }
}

/**
 * Admin yetkisi olmayanları ana sayfaya yönlendirir.
 */
function requireAdmin() {
    if (!isAdmin()) {
        window.location.href = 'index.html';
    }
}

// ===== 9. PROFİL İŞLEMLERİ =====

/**
 * Kullanıcı adını günceller.
 */
function updateUsername(userId, newUsername) {
    try {
        // Yeni kullanıcı adı başkası tarafından kullanılıyor mu?
        const existing = queryOne(`SELECT id FROM users WHERE username = ? AND id != ?`, [newUsername, userId]);
        if (existing) return { success: false, message: 'Bu kullanıcı adı zaten alınmış!' };

        db.run(`UPDATE users SET username = ? WHERE id = ?`, [newUsername, userId]);
        autoSave();
        // window.name'i güncelle
        const user = getCurrentUser();
        if (user) { user.username = newUsername; var j = JSON.stringify(user); try { localStorage.setItem('libUser', j); } catch(e) {} try { window.name = j; } catch(e) {} try { sessionStorage.setItem('currentUser', j); } catch(e) {} }
        return { success: true, message: 'Kullanıcı adı güncellendi!' };
    } catch (e) { return { success: false, message: 'Hata: ' + e.message }; }
}

/**
 * Kullanıcı e-postasını günceller.
 */
function updateEmail(userId, newEmail) {
    try {
        const existing = queryOne(`SELECT id FROM users WHERE email = ? AND id != ?`, [newEmail, userId]);
        if (existing) return { success: false, message: 'Bu e-posta zaten kullanılıyor!' };

        db.run(`UPDATE users SET email = ? WHERE id = ?`, [newEmail, userId]);
        autoSave();
        const user = getCurrentUser();
        if (user) { user.email = newEmail; var j = JSON.stringify(user); try { localStorage.setItem('libUser', j); } catch(e) {} try { window.name = j; } catch(e) {} try { sessionStorage.setItem('currentUser', j); } catch(e) {} }
        return { success: true, message: 'E-posta güncellendi!' };
    } catch (e) { return { success: false, message: 'Hata: ' + e.message }; }
}

/**
 * Şifreyi günceller (eski şifreyi doğrular).
 */
function updatePassword(userId, oldPassword, newPassword) {
    try {
        const user = queryOne(`SELECT password FROM users WHERE id = ?`, [userId]);
        if (!user) return { success: false, message: 'Kullanıcı bulunamadı!' };
        if (user.password !== hashPassword(oldPassword)) return { success: false, message: 'Eski şifre yanlış!' };

        db.run(`UPDATE users SET password = ? WHERE id = ?`, [hashPassword(newPassword), userId]);
        autoSave();
        return { success: true, message: 'Şifre güncellendi!' };
    } catch (e) { return { success: false, message: 'Hata: ' + e.message }; }
}

/**
 * Profil resmini günceller.
 */
function updateProfileImage(userId, imageUrl) {
    try {
        db.run(`UPDATE users SET profile_image = ? WHERE id = ?`, [imageUrl, userId]);
        autoSave();
        const user = getCurrentUser();
        if (user) { user.profile_image = imageUrl; var j = JSON.stringify(user); try { localStorage.setItem('libUser', j); } catch(e) {} try { window.name = j; } catch(e) {} try { sessionStorage.setItem('currentUser', j); } catch(e) {} }
        return { success: true, message: 'Profil resmi güncellendi!' };
    } catch (e) { return { success: false, message: 'Hata: ' + e.message }; }
}

// ===== 10. KİTAP İŞLEMLERİ =====

/**
 * Tüm kitapları getirir.
 * @param {string} search - İsteğe bağlı arama terimi
 * @returns {Array} Kitap nesneleri dizisi
 */
function getBooks(search = '') {
    let query = `SELECT * FROM books`;
    let params = [];
    
    if (search.trim()) {
        // LIKE: Büyük/küçük harf duyarsız arama
        // %: Herhangi bir karakter dizisi (wildcard)
        query += ` WHERE title LIKE ? OR author LIKE ? OR category LIKE ?`;
        const term = `%${search.trim()}%`;
        params = [term, term, term];
    }
    
    query += ` ORDER BY title ASC`;
    
    return queryAll(query, params);
}

/**
 * ID'ye göre tek bir kitap getirir.
 * @param {number} id - Kitap ID'si
 * @returns {object|null} Kitap nesnesi veya null
 */
function getBook(id) {
    return queryOne(`SELECT * FROM books WHERE id = ?`, [id]);
}

/**
 * Yeni kitap ekler (admin işlemi).
 */
function addBook(title, author, isbn, category, year, copies, description) {
    try {
        db.run(`
            INSERT INTO books (title, author, isbn, category, publish_year, copies_available, total_copies, description)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `, [title, author, isbn, category, year, copies, copies, description]);
        autoSave();
        return { success: true, message: 'Kitap başarıyla eklendi!' };
    } catch (e) {
        return { success: false, message: 'Kitap eklenirken hata: ' + e.message };
    }
}

/**
 * Kitabı siler (admin işlemi).
 */
function deleteBook(id) {
    try {
        db.run(`DELETE FROM books WHERE id = ?`, [id]);
        autoSave();
        return { success: true, message: 'Kitap silindi.' };
    } catch (e) {
        return { success: false, message: 'Silme hatası: ' + e.message };
    }
}

/**
 * Kitap sayısını döndürür.
 */
function getBookCount() {
    const row = queryOne(`SELECT COUNT(*) as count FROM books`);
    return row ? row.count : 0;
}

/**
 * Tüm kategorileri ve her kategorideki kitap sayısını getirir.
 */
function getCategories() {
    return queryAll(`SELECT category, COUNT(*) as count FROM books WHERE category != '' GROUP BY category ORDER BY category ASC`);
}

/**
 * Kategoriye göre kitapları getirir.
 */
function getBooksByCategory(category, search = '') {
    let sql = `SELECT * FROM books WHERE category = ?`;
    let params = [category];
    if (search.trim()) {
        sql += ` AND (title LIKE ? OR author LIKE ?)`;
        const term = `%${search.trim()}%`;
        params.push(term, term);
    }
    sql += ` ORDER BY title ASC`;
    return queryAll(sql, params);
}

function getUserCount() {
    const row = queryOne(`SELECT COUNT(*) as count FROM users`);
    return row ? row.count : 0;
}

function getBorrowedCount() {
    const row = queryOne(`SELECT COUNT(*) as count FROM borrowed_books WHERE return_date IS NULL`);
    return row ? row.count : 0;
}

// ===== 11. ÖDÜNÇ İŞLEMLERİ =====

/**
 * Bir kitabı ödünç alır.
 */
function borrowBook(userId, bookId) {
    try {
        // Önce kitap var mı ve stokta var mı kontrol et
        const book = getBook(bookId);
        if (!book) return { success: false, message: 'Kitap bulunamadı!' };
        if (book.copies_available <= 0) return { success: false, message: 'Kitap şu an ödünç verilemiyor!' };
        
        // Kullanıcının daha önce alıp teslim etmediği kitap var mı?
        const existing = queryOne(`
            SELECT id FROM borrowed_books 
            WHERE user_id = ? AND book_id = ? AND return_date IS NULL
        `, [userId, bookId]);
        
        if (existing) {
            return { success: false, message: 'Bu kitabı zaten ödünç almışsınız!' };
        }
        
        // Vade tarihi: 14 gün sonra
        const dueDate = new Date();
        dueDate.setDate(dueDate.getDate() + 14);
        
        // Ödünç kaydı oluştur
        db.run(`
            INSERT INTO borrowed_books (user_id, book_id, due_date)
            VALUES (?, ?, ?)
        `, [userId, bookId, dueDate.toISOString()]);
        
        // Stok sayısını azalt
        db.run(`
            UPDATE books SET copies_available = copies_available - 1 WHERE id = ?
        `, [bookId]);
        
        autoSave();
        return { success: true, message: 'Kitap başarıyla ödünç alındı! Teslim tarihi: ' + dueDate.toLocaleDateString('tr-TR') };
    } catch (e) {
        return { success: false, message: 'Ödünç alma hatası: ' + e.message };
    }
}

/**
 * Bir kitabı iade eder.
 */
function returnBook(borrowedId) {
    try {
        // Ödünç kaydını bul
        const record = queryOne(`SELECT book_id FROM borrowed_books WHERE id = ?`, [borrowedId]);
        if (!record) {
            return { success: false, message: 'Ödünç kaydı bulunamadı!' };
        }
        
        const bookId = record.book_id;
        
        // İade tarihini güncelle
        db.run(`
            UPDATE borrowed_books SET return_date = CURRENT_TIMESTAMP WHERE id = ?
        `, [borrowedId]);
        
        // Stok sayısını artır
        db.run(`
            UPDATE books SET copies_available = copies_available + 1 WHERE id = ?
        `, [bookId]);
        
        autoSave();
        return { success: true, message: 'Kitap başarıyla iade edildi!' };
    } catch (e) {
        return { success: false, message: 'İade hatası: ' + e.message };
    }
}

/**
 * Kullanıcının ödünç aldığı kitapları getirir.
 */
function getUserBorrowedBooks(userId) {
    return queryAll(`
        SELECT bb.id as borrowed_id, bb.borrow_date, bb.due_date, bb.return_date,
               b.id as book_id, b.title, b.author, b.isbn, b.cover_image
        FROM borrowed_books bb
        JOIN books b ON bb.book_id = b.id
        WHERE bb.user_id = ?
        ORDER BY bb.borrow_date DESC
    `, [userId]);
}

/**
 * Aktif (henüz iade edilmemiş) ödünç kitapları getirir.
 */
function getUserActiveBorrows(userId) {
    return queryAll(`
        SELECT bb.id as borrowed_id, bb.borrow_date, bb.due_date,
               b.id as book_id, b.title, b.author, b.isbn
        FROM borrowed_books bb
        JOIN books b ON bb.book_id = b.id
        WHERE bb.user_id = ? AND bb.return_date IS NULL
        ORDER BY bb.due_date ASC
    `, [userId]);
}

/**
 * Tüm ödünç kayıtlarını getirir (admin).
 */
function getAllBorrowedBooks() {
    return queryAll(`
        SELECT bb.id as borrowed_id, bb.borrow_date, bb.due_date, bb.return_date,
               b.id as book_id, b.title, b.author,
               u.id as user_id, u.username, u.full_name
        FROM borrowed_books bb
        JOIN books b ON bb.book_id = b.id
        JOIN users u ON bb.user_id = u.id
        ORDER BY bb.borrow_date DESC
    `);
}

/**
 * Toplam ödünç alınmış kitap sayısı (tüm zamanlar).
 */
function getTotalBorrowedCount() {
    const row = queryOne(`SELECT COUNT(*) as count FROM borrowed_books`);
    return row ? row.count : 0;
}

/**
 * Kullanıcı listesini getirir (admin).
 */
function getAllUsers() {
    return queryAll(`SELECT id, username, email, full_name, role, created_at FROM users ORDER BY created_at DESC`);
}

// ===== 12. VERİTABANINI BAŞLAT =====
// Sayfa yüklendiğinde otomatik olarak veritabanını başlat
initDatabase();
